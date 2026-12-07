// Geo-expansion ticket 04 (migration 0052): how the gazetteer loader's own sources rows are told apart. No imports: the
// scripts load this file with Node's type stripping.

/**
 * sources.acquisition_method of every row the loader writes. Reserved: migration 0052's policies and its trigger
 * sources_loader_mark use the same literal (tests/integration/gazetteer-loader.test.ts ties them), and an import's
 * source may not use it (lib/imports/rows.ts).
 */
export const LOADER_MARK = "gazetteer loader"

/** The page that carries every source's credit (ADR-0012 §3). */
export const METHODOLOGY_PAGE = "content/pages/methodology.md"

/**
 * The credits a set of sources lacks on the methodology page: each source's attribution word for word (whitespace
 * flattened), public-domain sources aside, and a CC BY source's says the data was changed. One rule for `pnpm
 * data:guard` (the loaded sources' rows) and `pnpm gazetteer credits` (the manifest's sources, before any load).
 */
export function creditProblems(
  sources: { name: string; license: string; attribution: string | null }[],
  methodology: string,
): string[] {
  const flat = (text: string) => text.replace(/\s+/g, " ").trim()
  const page = flat(methodology)
  return sources.flatMap((r) => {
    const license = r.license.trim()
    const attribution = flat(r.attribution ?? "")
    if (license === "Public domain") return []
    if (!attribution) return [`source "${r.name}" has no attribution`]
    if (license.startsWith("CC BY") && !/\bchanged\b/i.test(attribution))
      return [`source "${r.name}": its attribution does not say the data was changed`]
    return page.includes(attribution)
      ? []
      : [`source "${r.name}": its attribution is not on ${METHODOLOGY_PAGE}: "${attribution}"`]
  })
}

/** sources.allowed_use of a labelled fixture extract's rows: `pnpm data:guard` reports their places as fixture data. */
export const FIXTURE_USE = "labelled fixture extract, local only"
