import pg from "pg"

// Test-side database connections (ticket 82): the same login roles the app uses, and the migration owner for setup.
// Values arrive as the app reads them (lib/db/pool.ts): dates as text, counts and areas as numbers. Per pool, so a
// Better Auth instance in the same test keeps its Date objects.
const parsers: Record<number, (value: string) => unknown> = {
  [pg.types.builtins.DATE]: (v) => v,
  [pg.types.builtins.TIMESTAMPTZ]: (v) => v,
  [pg.types.builtins.TIMESTAMP]: (v) => v,
  [pg.types.builtins.INT8]: (v) => Number(v),
  [pg.types.builtins.NUMERIC]: (v) => Number(v),
}
const types = {
  getTypeParser: ((oid: number, format?: "text" | "binary") =>
    parsers[oid] ?? pg.types.getTypeParser(oid, format)) as typeof pg.types.getTypeParser,
}

const pool = (name: string) => {
  const connectionString = process.env[name]
  if (!connectionString) throw new Error(`Set ${name} (pnpm db:env).`)
  return new pg.Pool({ connectionString, max: 2, types })
}

/** Pools for one test file; call `end()` in afterAll. */
export function testDb() {
  const pools = {
    public: pool("DATABASE_URL_PUBLIC"),
    app: pool("DATABASE_URL_APP"),
    auth: pool("DATABASE_URL_AUTH"),
    admin: pool("DATABASE_URL_ADMIN"),
  }
  const rows =
    (which: keyof typeof pools) =>
    async <T = Record<string, unknown>>(sql: string, values: unknown[] = []) =>
      (await pools[which].query(sql, values)).rows as T[]
  return {
    pools,
    asPublic: rows("public"),
    asApp: rows("app"),
    asAuth: rows("auth"),
    asAdmin: rows("admin"),
    end: () => Promise.all(Object.values(pools).map((p) => p.end())),
  }
}
