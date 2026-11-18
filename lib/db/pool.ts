import "server-only"

import pg from "pg"

import { report } from "@/lib/monitoring"

// Server-only database access (ticket 82, ADR-0008 §2, ADR-0007). Each pool logs in as the least-privileged role for its
// job: `publicDb` as atlas_public (the published projections, reference data and search_shops only), `appDb` as
// atlas_app (the server's own writes: nominations, rate limits, audit events, staff factors and step-ups), `authDb` as
// atlas_auth (Better Auth's tables only; migrations 0003, 0004). No browser ever
// gets a database URL. Reads fail fast (2 seconds to connect and to answer, no retries): an unreachable
// database must give Proxy's 503 at once (ADR-0007 F8).

// Values arrive as the app already used them: dates and timestamps as text, counts and areas as numbers. Per pool, not
// global, so Better Auth's own pool (authDb) keeps the Date objects it expects.
const parsers: Record<number, (value: string) => unknown> = {
  [pg.types.builtins.DATE]: (v) => v,
  [pg.types.builtins.TIMESTAMPTZ]: (v) => v,
  [pg.types.builtins.TIMESTAMP]: (v) => v,
  [pg.types.builtins.INT8]: (v) => Number(v),
  [pg.types.builtins.NUMERIC]: (v) => Number(v),
}
const appTypes = {
  getTypeParser: ((oid: number, format?: "text" | "binary") =>
    parsers[oid] ?? pg.types.getTypeParser(oid, format)) as typeof pg.types.getTypeParser,
}

type PoolUrl = "DATABASE_URL_PUBLIC" | "DATABASE_URL_APP" | "DATABASE_URL_AUTH"

/** A statement slower than this reaches monitoring (the pool cancels at 2 s; the searches take about 1 ms warm). */
const SLOW_MS = 500

/**
 * Ticket 66: the database's health to monitoring. An idle client's error (the server restarted, the network dropped)
 * is reported instead of crashing the process; a slow statement is reported with its pool's role and its duration,
 * never its text or its values. Promise-style queries only: a callback-style call passes through untouched.
 */
function watch(pool: pg.Pool, role: PoolUrl) {
  pool.on("error", (error) =>
    report({ event: "db_client_error", role, code: (error as { code?: string }).code ?? "error" }),
  )
  const query = pool.query.bind(pool) as (...args: unknown[]) => Promise<unknown>
  pool.query = ((...args: unknown[]) => {
    if (typeof args.at(-1) === "function") return query(...args)
    const started = performance.now()
    return query(...args).finally(() => {
      const ms = performance.now() - started
      if (ms > SLOW_MS) report({ event: "db_slow", level: "warning", role, ms: Math.round(ms) })
    })
  }) as typeof pool.query
}
const pools = new Map<PoolUrl, pg.Pool>()

function pool(role: PoolUrl, types: typeof appTypes | undefined = appTypes) {
  let existing = pools.get(role)
  if (!existing) {
    const connectionString = process.env[role]
    if (!connectionString) throw new Error(`Set ${role} (local: pnpm db:env).`)
    existing = new pg.Pool({
      connectionString,
      max: 5,
      connectionTimeoutMillis: 2_000,
      statement_timeout: 2_000,
      query_timeout: 2_000,
      types,
    })
    watch(existing, role)
    pools.set(role, existing)
  }
  return existing
}

/** atlas_public: an anonymous visitor's rights exactly, so a query mistake cannot expose unpublished data. */
export const publicDb = () => pool("DATABASE_URL_PUBLIC")
/** atlas_app: the request-handling server's writes, each one granted explicitly (ADR-0008). */
export const appDb = () => pool("DATABASE_URL_APP")
/** atlas_auth: Better Auth's own role, its tables in schema auth only, with pg's default value types. */
export const authDb = () => pool("DATABASE_URL_AUTH", undefined)

export type Db = pg.Pool | pg.PoolClient

/** Closes every pool, so the next query connects anew (tests that point a role's URL elsewhere; shutdown). */
export async function endPools() {
  const all = [...pools.values()]
  pools.clear()
  await Promise.all(all.map((p) => p.end()))
}
