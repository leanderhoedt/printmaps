import pg from "pg"
import { expect, it } from "vitest"

import { ENUMS } from "../../lib/db/types"

// Ticket 82: the hand-written enums in lib/db/types.ts are exactly the database's, in the database's order.
it("lib/db/types.ts lists every enum of the schema, value for value", async () => {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL_ADMIN })
  await client.connect()
  try {
    const { rows } = await client.query<{ name: string; values: string[] }>(
      `select t.typname as name, array_agg(e.enumlabel::text order by e.enumsortorder) as values
       from pg_type t join pg_enum e on e.enumtypid = t.oid join pg_namespace n on n.oid = t.typnamespace
       where n.nspname = 'public' group by t.typname order by t.typname`,
    )
    expect(Object.fromEntries(rows.map((r) => [r.name, r.values]))).toEqual(ENUMS)
  } finally {
    await client.end()
  }
})
