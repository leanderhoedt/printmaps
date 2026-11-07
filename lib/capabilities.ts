import "server-only"

import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { parse } from "yaml"

import { publicDb } from "@/lib/db/pool"
import { listIndexable } from "@/lib/seo"

/**
 * Capability pages (ticket 41, FR-039, FR-037): one per active process or finishing term. Its definition is public
 * only when approved (`approved: { by, date }` in content/taxonomy, ADR-0004); in demo mode active drafts show too,
 * labelled (D-035).
 */
export type Capability = {
  id: string
  kind: "process" | "finishing"
  label: string
  definition: string
  approved: boolean
}

const ID = /^[a-z0-9_]+$/

/** An active process or finishing term, or null for anything else (an inactive or unknown term, a product). */
export async function activeCapability(id: string): Promise<Omit<Capability, "approved"> | null> {
  if (!ID.test(id)) return null
  const { rows } = await publicDb().query<Omit<Capability, "approved">>(
    `select id, kind, label, definition from public.taxonomy_terms
     where id = $1 and active and kind in ('process', 'finishing')`,
    [id],
  )
  return rows[0] ?? null
}

/** The term's approval as content/taxonomy records it (the files are the source, ADR-0004). */
export async function definitionApproved(id: string, kind: Capability["kind"]): Promise<boolean> {
  const file =
    kind === "process"
      ? await readFile(join(process.cwd(), "content/taxonomy/processes.yaml"), "utf8")
      : await readFile(join(process.cwd(), "content/taxonomy/finishing.yaml"), "utf8")
  const terms = parse(file) as { id: string; approved?: { by?: string; date?: string } | null }[]
  const approved = terms.find((t) => t.id === id)?.approved
  return Boolean(approved?.by && approved.date)
}

/** Every active process and finishing term with its count of published shops, for the sitemap (uncached). */
export async function capabilityCounts(): Promise<
  { id: string; kind: Capability["kind"]; shops: number }[]
> {
  const { rows } = await publicDb().query<{ id: string; kind: Capability["kind"]; shops: number }>(
    `select t.id, t.kind, count(distinct c.shop_id)::int as shops
     from public.taxonomy_terms t
     left join public.public_shop_capabilities c on c.term_id = t.id
     where t.active and t.kind in ('process', 'finishing')
     group by t.id, t.kind order by t.id`,
  )
  return rows
}

/** The capability pages that are for search engines now: an approved definition and enough published shops. */
export async function indexableCapabilityPaths(): Promise<string[]> {
  const paths: string[] = []
  for (const { id, kind, shops } of await capabilityCounts())
    if (listIndexable(await definitionApproved(id, kind), shops)) paths.push(`/capabilities/${id}`)
  return paths
}
