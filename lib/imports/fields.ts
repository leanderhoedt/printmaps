// Ticket 52 (FR-036): what an import reads, shared by lib/imports and the dry run's form (a client module: no logic).

/** The fields a row can fill, in the preview's order. */
export const IMPORT_FIELDS = [
  "name",
  "place",
  "country",
  "postal_code",
  "website",
  "email",
  "phone",
  "description",
  "lat",
  "lng",
  "capabilities",
] as const
export type ImportField = (typeof IMPORT_FIELDS)[number]
/** Each field's column: an index into the header row, or null when the file has none. */
export type Mapping = Record<ImportField, number | null>

// A Server Action takes 1 MB (Next.js's default, kept for every action; image uploads go to Route Handlers): the
// file, its multipart framing and the source fields fit under it. ponytail: a larger dataset goes in several batches; raise the action's limit if that hurts.
export const MAX_BYTES = 900_000
/** Ticket 95: what an editor says a possible duplicate is (D-065). */
export const CHOICES = ["skip", "location", "business"] as const
export type Choice = (typeof CHOICES)[number]
export const MAX_ROWS = 5000
export const MAX_COLUMNS = 50
export type FileProblem = "missing" | "size" | "encoding" | "quotes" | "empty" | "rows" | "wide"

/** What is wrong with a value: a message key of admin.imports.problems, the field it belongs to, its parameters. */
export type ProblemCode =
  | "cell_length"
  | "formula"
  | "name_missing"
  | "name_length"
  | "place_missing"
  | "place_unknown"
  | "place_ambiguous"
  | "place_unknown_in"
  | "country_unknown"
  | "postal"
  | "postal_format"
  | "postal_none"
  | "website"
  | "email"
  | "phone"
  | "description_length"
  | "point_half"
  | "point_number"
  | "swapped"
  | "outside"
  | "uncovered"
  | "capability_format"
  | "capability_term"
  | "capability_provision"
  | "capability_repeated"
  | "erased"
  | "town_only"
export type Problem = { field: ImportField; code: ProblemCode; params?: Record<string, string> }
/**
 * What the editor reviews before importing a row, which does not refuse it (geo-expansion ticket 01, migration 0049): a
 * postal code the gazetteer does not confirm (a country whose rule is `review`), a point outside its country's polygon
 * but within the border tolerance. A message key of admin.imports.warnings.
 */
export type Warning = {
  field: ImportField
  code: "postal_unconfirmed" | "near_border"
  params: Record<string, string>
}

/**
 * The batch's source (docs/05 "Listing source requirements": source, URL or licence, acquisition method, date,
 * attribution, allowed-use assessment), kept with every listing it creates (ticket 57). OpenStreetMap is not offered:
 * an OSM import waits for legal review and its own provenance (D-009, DP-25).
 */
export const SOURCE_TYPES = ["manual", "shop_website", "self_report", "other"] as const
export const SOURCE_FIELDS = [
  "name",
  "type",
  "url",
  "licence",
  "acquisition",
  "captured",
  "attribution",
  "allowedUse",
] as const
export type SourceField = (typeof SOURCE_FIELDS)[number]
