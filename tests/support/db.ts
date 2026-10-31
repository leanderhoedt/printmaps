import pg from "pg"

// Test-side database connections (ticket 82): the same login roles the app uses, and the migration owner for setup.
// Values arrive as the app reads them (lib/db/pool.ts): dates as text, counts and areas as numbers.
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v)
pg.types.setTypeParser(pg.types.builtins.TIMESTAMPTZ, (v) => v)
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v))
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => Number(v))

const pool = (name: string) => {
  const connectionString = process.env[name]
  if (!connectionString) throw new Error(`Set ${name} (pnpm db:env).`)
  return new pg.Pool({ connectionString, max: 2 })
}

/** Pools for one test file; call `end()` in afterAll. */
export function testDb() {
  const pools = {
    public: pool("DATABASE_URL_PUBLIC"),
    app: pool("DATABASE_URL_APP"),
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
    asAdmin: rows("admin"),
    end: () => Promise.all(Object.values(pools).map((p) => p.end())),
  }
}
