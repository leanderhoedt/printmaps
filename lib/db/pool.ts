import "server-only"

import pg from "pg"

// Server-only database access (ticket 82, ADR-0008 §2, ADR-0007). Each pool logs in as the least-privileged role for its
// job: `publicDb` as atlas_public (the published projections, reference data and search_shops only), `appDb` as
// atlas_app (the server's own writes: nominations, rate limits, audit events, sessions, staff factors). No browser ever
// gets a database URL. Reads fail fast (2-second statement timeout, 5 seconds to connect, no retries): an unreachable
// database must give Proxy's 503 at once (ADR-0007 F8).

// Values arrive as the app already used them: dates and timestamps as text, counts and areas as numbers.
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v)
pg.types.setTypeParser(pg.types.builtins.TIMESTAMPTZ, (v) => v)
pg.types.setTypeParser(pg.types.builtins.TIMESTAMP, (v) => v)
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v))
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => Number(v))

type Role = "DATABASE_URL_PUBLIC" | "DATABASE_URL_APP"
const pools = new Map<Role, pg.Pool>()

function pool(role: Role) {
  let existing = pools.get(role)
  if (!existing) {
    const connectionString = process.env[role]
    if (!connectionString) throw new Error(`Set ${role} (local: pnpm db:env).`)
    existing = new pg.Pool({
      connectionString,
      max: 5,
      connectionTimeoutMillis: 5_000,
      statement_timeout: 2_000,
      query_timeout: 5_000,
    })
    pools.set(role, existing)
  }
  return existing
}

/** atlas_public: an anonymous visitor's rights exactly, so a query mistake cannot expose unpublished data. */
export const publicDb = () => pool("DATABASE_URL_PUBLIC")
/** atlas_app: the request-handling server's writes, each one granted explicitly (ADR-0008). */
export const appDb = () => pool("DATABASE_URL_APP")

export type Db = pg.Pool | pg.PoolClient
