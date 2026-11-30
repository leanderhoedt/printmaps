// Geo-expansion ticket 04 (migration 0052): how the gazetteer loader's own sources rows are told apart. No imports: the
// scripts load this file with Node's type stripping.

/**
 * sources.acquisition_method of every row the loader writes. Reserved: migration 0052's policies and its trigger
 * sources_loader_mark use the same literal (tests/integration/gazetteer-loader.test.ts ties them), and an import's
 * source may not use it (lib/imports/rows.ts).
 */
export const LOADER_MARK = "gazetteer loader"

/** sources.allowed_use of a labelled fixture extract's rows: `pnpm data:guard` reports their places as fixture data. */
export const FIXTURE_USE = "labelled fixture extract, local only"
