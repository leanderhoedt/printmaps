import "server-only"

import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { parse } from "yaml"

import { publicDb } from "@/lib/db/pool"
import { searchShops } from "@/lib/discovery/search"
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
}

const ID = /^[a-z0-9_]+$/

/** An active process or finishing term, or null for anything else (an inactive or unknown term, a product). */
export async function activeCapability(id: string): Promise<Capability | null> {
  if (!ID.test(id)) return null
  const { rows } = await publicDb().query<Capability>(
    `select id, kind, label, definition from public.taxonomy_terms
     where id = $1 and active and kind in ('process', 'finishing')`,
    [id],
  )
  return rows[0] ?? null
}

/** A capability page's list: the published shops that list the term, by name (FR-011). Its preview counts the same. */
export const capabilityShops = (term: Capability) =>
  searchShops({
    radiusKm: null,
    sort: "relevance",
    pageSize: 50,
    terms: { [term.kind]: [term.id] },
  })

/** The ids a taxonomy file marks approved, with a name and a date; a file that is not a list approves nothing. */
export function approvedIds(text: string): Set<string> {
  const terms: unknown = parse(text)
  if (!Array.isArray(terms)) return new Set()
  return new Set(
    terms
      .filter((t) => t?.approved?.by && t.approved.date && typeof t.id === "string")
      .map((t) => t.id as string),
  )
}

// ponytail: each file is read once per server process; an approval is a content change, so it ships with a deploy.
const approvals = new Map<Capability["kind"], Promise<Set<string>>>()

/** The term's approval as content/taxonomy records it (the files are the source, ADR-0004). */
export function definitionApproved(id: string, kind: Capability["kind"]): Promise<boolean> {
  let ids = approvals.get(kind)
  if (!ids) {
    ids = (
      kind === "process"
        ? readFile(join(process.cwd(), "content/taxonomy/processes.yaml"), "utf8")
        : readFile(join(process.cwd(), "content/taxonomy/finishing.yaml"), "utf8")
    )
      .then(approvedIds)
      .catch((error: unknown) => {
        approvals.delete(kind) // a failed read is tried again next time
        throw error
      })
    approvals.set(kind, ids)
  }
  return ids.then((approved) => approved.has(id))
}

/**
 * Every active process and finishing term with its count of published shops that list it with a known provision
 * (in-house or outsourced). "Not confirmed" alone never makes a page worth indexing. Uncached, like the sitemap.
 */
export async function capabilityCounts(): Promise<
  { id: string; kind: Capability["kind"]; known: number }[]
> {
  const { rows } = await publicDb().query<{ id: string; kind: Capability["kind"]; known: number }>(
    `select t.id, t.kind, count(distinct c.shop_id) filter (where c.provision <> 'unknown')::int as known
     from public.taxonomy_terms t
     left join public.public_shop_capabilities c on c.term_id = t.id
     where t.active and t.kind in ('process', 'finishing')
     group by t.id, t.kind order by t.id`,
  )
  return rows
}

/** Whether a capability page is for search engines: an approved definition and 3 shops with a known provision. */
export const capabilityIndexable = (
  approved: boolean,
  id: string,
  counts: { id: string; known: number }[],
) => listIndexable(approved, counts.find((c) => c.id === id)?.known ?? 0)

/** The capability pages that are for search engines now (the sitemap's list). */
export async function indexableCapabilityPaths(): Promise<string[]> {
  const counts = await capabilityCounts()
  const paths: string[] = []
  for (const { id, kind } of counts)
    if (capabilityIndexable(await definitionApproved(id, kind), id, counts))
      paths.push(`/capabilities/${id}`)
  return paths
}
