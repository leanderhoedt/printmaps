import { isPublicWebsite, safeExternalUrl } from "@/lib/external-link"
import { findPlace, normalize, type PlaceNames } from "@/lib/places"
import { EMAIL, PHONE } from "@/lib/shops/contact-rules"

/*
 * Ticket 52 (FR-036, FR-054.3; TEST-SEAMS S10): reading a CSV file for the import's dry run. Pure: the file's text, the
 * column mapping, the gazetteer and the active terms in; each row's values and problems out. What only the atlas can
 * answer (duplicates, the place's postal codes and coverage area, erased values, "town only") is the database's, in
 * lib/imports/preview.ts. Nothing here or there writes.
 */

/** The fields a row can fill, in the preview's order. */
export const IMPORT_FIELDS = [
  "name",
  "place",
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

// A Server Action takes 1 MB (Next.js's default, kept for every action): the file, its multipart framing and the
// source fields fit under it. ponytail: a larger dataset goes in several batches; raise the action's limit if that hurts.
export const MAX_BYTES = 900_000
export const MAX_ROWS = 5000
const MAX_CELL = 2048
const PROVISIONS = ["in_house", "outsourced", "unknown"] as const

/** What is wrong with a value, as a message key of admin.imports.problems and its parameters. */
export type Problem = { field: ImportField; code: string; params?: Record<string, string> }
export type FileProblem = "missing" | "size" | "encoding" | "quotes" | "empty" | "rows"

/** A row as the dry run reads it: the cells it mapped, as text (never evaluated), and what the database is asked. */
export type ImportRow = {
  /** The row's number, as a spreadsheet counts it: the header is 1 (blank lines are not counted). */
  n: number
  values: Partial<Record<ImportField, string>>
  problems: Problem[]
  /** The place's slug, and the website and point as a listing would store them. */
  place: string | null
  website: string | null
  point: [lng: number, lat: number] | null
  capabilities: { term: string; provision: (typeof PROVISIONS)[number] }[]
}

// Header names in English, Dutch and French, compared as places are (lower case, no accents or punctuation).
const HEADERS: Record<ImportField, string[]> = {
  name: [
    "name",
    "shop name",
    "business name",
    "company",
    "naam",
    "bedrijfsnaam",
    "nom",
    "entreprise",
  ],
  place: [
    "place",
    "city",
    "town",
    "municipality",
    "plaats",
    "stad",
    "gemeente",
    "ville",
    "commune",
  ],
  postal_code: ["postal code", "postcode", "zip", "zip code", "code postal"],
  website: ["website", "url", "site", "web", "site web", "site internet"],
  email: ["email", "e mail", "mail", "courriel"],
  phone: ["phone", "telephone", "tel", "telefoon"],
  description: ["description", "about", "beschrijving", "omschrijving"],
  lat: ["lat", "latitude", "breedtegraad"],
  lng: ["lng", "lon", "long", "longitude", "lengtegraad"],
  capabilities: ["capabilities", "specialties", "specialities", "processes"],
}

/** Each field's column by its header name; a column is used once, by the first field that names it. */
export function autoMapping(headers: string[]): Mapping {
  const names = headers.map(normalize)
  const taken = new Set<number>()
  return Object.fromEntries(
    IMPORT_FIELDS.map((field) => {
      const i = names.findIndex(
        (name, i) => !taken.has(i) && HEADERS[field].map(normalize).includes(name),
      )
      if (i >= 0) taken.add(i)
      return [field, i >= 0 ? i : null]
    }),
  ) as Mapping
}

/**
 * RFC 4180 records from a file's text: quoted fields with doubled quotes inside, CRLF or LF, a leading BOM dropped,
 * blank lines skipped. The delimiter is the header line's commas or semicolons, whichever it has more of (Excel saves
 * semicolons where the decimal sign is a comma, as in Belgium). Null when a quote is never closed.
 */
export function parseCsv(text: string): string[][] | null {
  const source = text.replace(/^﻿/, "")
  const head = source.slice(0, source.search(/\r?\n|$/))
  const delimiter = head.split(";").length > head.split(",").length ? ";" : ","
  const records: string[][] = []
  let record: string[] = []
  let cell = ""
  let quoted = false
  let i = 0
  const end = () => {
    record.push(cell)
    cell = ""
  }
  while (i < source.length) {
    const c = source[i]!
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') {
        cell += '"'
        i += 2
        continue
      }
      if (c === '"') quoted = false
      else cell += c
      i++
      continue
    }
    if (c === '"' && cell === "") quoted = true
    else if (c === delimiter) end()
    else if (c === "\n" || c === "\r") {
      end()
      if (record.some((v) => v !== "")) records.push(record)
      record = []
      if (c === "\r" && source[i + 1] === "\n") i++
    } else cell += c
    i++
  }
  if (quoted) return null
  end()
  if (record.some((v) => v !== "")) records.push(record)
  return records
}

/** The file's records, or why it cannot be read. */
export function readFile(bytes: Uint8Array): { records: string[][] } | { problem: FileProblem } {
  if (!bytes.length) return { problem: "missing" }
  if (bytes.length > MAX_BYTES) return { problem: "size" }
  let text: string
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    return { problem: "encoding" }
  }
  const records = parseCsv(text)
  if (!records) return { problem: "quotes" }
  if (records.length < 2) return { problem: "empty" }
  if (records.length - 1 > MAX_ROWS) return { problem: "rows" }
  return { records }
}

/**
 * A cell a spreadsheet would run as a formula (OWASP's CSV injection: `=` or `@` first, or `+` or `-` before anything
 * but a digit, a decimal point or a space; a leading tab or line break is trimmed away). Refused, never evaluated: the
 * preview shows it as text and the row is not imported.
 */
const FORMULA = /^(?:[=@]|[+-](?![\d. ]))/

/** A coordinate as a number, a decimal comma read as a point. */
const coordinate = (text: string) => {
  const value = text.replace(",", ".")
  return /^-?\d{1,3}(?:\.\d+)?$/.test(value) ? Number(value) : null
}

/** Reads every data row through the mapping. `terms`: the active terms an import may list, by id. */
export function readRows(
  records: string[][],
  mapping: Mapping,
  places: PlaceNames[],
  terms: Map<string, string>,
): ImportRow[] {
  return records.slice(1).map((record, index) => {
    const values: ImportRow["values"] = {}
    const problems: Problem[] = []
    const problem = (field: ImportField, code: string, params?: Record<string, string>) =>
      problems.push({ field, code, ...(params ? { params } : {}) })
    for (const field of IMPORT_FIELDS) {
      const column = mapping[field]
      const value = column === null ? "" : (record[column] ?? "").trim()
      if (!value) continue
      values[field] = value
      if ([...value].length > MAX_CELL) problem(field, "cell_length")
      else if (FORMULA.test(value)) problem(field, "formula", { sign: value[0]! })
    }
    const v = values
    const flagged = (field: ImportField) => problems.some((p) => p.field === field)

    if (!v.name) problem("name", "name_missing")
    else if (!flagged("name") && ([...v.name].length < 2 || [...v.name].length > 120))
      problem("name", "name_length")

    let place: string | null = null
    if (!v.place) problem("place", "place_missing")
    else if (!flagged("place")) {
      const found = findPlace(v.place, places)
      if (found.place) place = found.place
      else if (found.suggestions.length)
        problem("place", "place_ambiguous", {
          value: v.place,
          places: found.suggestions.join(", "),
        })
      else problem("place", "place_unknown", { value: v.place })
    }

    const website = v.website && !flagged("website") ? safeExternalUrl(v.website) : null
    if (v.website && !flagged("website") && !(website && isPublicWebsite(v.website)))
      problem("website", "website", { value: v.website })
    if (v.email && !flagged("email") && !(EMAIL.test(v.email) && v.email.length <= 254))
      problem("email", "email", { value: v.email })
    if (v.phone && !flagged("phone") && !PHONE.test(v.phone))
      problem("phone", "phone", { value: v.phone })
    if (v.description && !flagged("description") && [...v.description].length > 500)
      problem("description", "description_length")

    let point: ImportRow["point"] = null
    if (v.lat || v.lng) {
      const [lat, lng] = [coordinate(v.lat ?? ""), coordinate(v.lng ?? "")]
      if (!v.lat || !v.lng) problem(v.lat ? "lng" : "lat", "point_half")
      else if (flagged("lat") || flagged("lng")) {
        // The cell's own problem says it.
      } else if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180)
        problem(lat === null || Math.abs(lat) > 90 ? "lat" : "lng", "point_number")
      else point = [lng, lat]
    }

    const capabilities: ImportRow["capabilities"] = []
    if (v.capabilities && !flagged("capabilities"))
      for (const part of v.capabilities
        .split(/[;,|]/)
        .map((p) => p.trim())
        .filter(Boolean)) {
        const [term = "", provision = "", ...rest] = part.split(":").map((p) => p.trim())
        if (!term || !provision || rest.length)
          problem("capabilities", "capability_format", { value: part })
        else if (!terms.has(term)) problem("capabilities", "capability_term", { value: term })
        else if (!(PROVISIONS as readonly string[]).includes(provision))
          problem("capabilities", "capability_provision", { value: provision })
        else if (capabilities.some((c) => c.term === term))
          problem("capabilities", "capability_repeated", { value: term })
        else capabilities.push({ term, provision: provision as (typeof PROVISIONS)[number] })
      }

    return { n: index + 2, values, problems, place, website, point, capabilities }
  })
}

/**
 * The batch's source (docs/05 "Listing source requirements": source, URL or licence, acquisition method, date,
 * attribution, allowed-use assessment), kept with every listing it creates (ticket 57). OpenStreetMap is not offered:
 * an OSM import waits for legal review and its own provenance (D-009, DP-25).
 */
export const SOURCE_TYPES = ["manual", "shop_website", "self_report", "other"] as const
export type ImportSource = {
  name: string
  type: (typeof SOURCE_TYPES)[number]
  url: string | null
  licence: string
  acquisition: string
  captured: string
  attribution: string
  allowedUse: string
}
export type SourceField = keyof ImportSource
export const SOURCE_FIELDS = [
  "name",
  "type",
  "url",
  "licence",
  "acquisition",
  "captured",
  "attribution",
  "allowedUse",
] as const satisfies readonly SourceField[]

/** A real calendar day as YYYY-MM-DD (JavaScript rolls 30 February over to March, so the date must read back the same). */
const isDay = (value: string) => {
  const day = new Date(`${value}T00:00:00Z`)
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(day.getTime()) &&
    day.toISOString().startsWith(value)
  )
}

const LIMITS: Record<Exclude<SourceField, "type" | "url" | "captured">, [number, number]> = {
  name: [2, 200],
  licence: [2, 200],
  acquisition: [3, 500],
  attribution: [2, 500],
  allowedUse: [10, 2000],
}

/** The source as typed, or each field that breaks its rule. `today`: YYYY-MM-DD; a capture date is not later. */
export function readSource(
  input: Partial<Record<SourceField, string>>,
  today: string,
): { source: ImportSource; problems: [] } | { problems: SourceField[] } {
  const v = Object.fromEntries(SOURCE_FIELDS.map((f) => [f, (input[f] ?? "").trim()])) as Record<
    SourceField,
    string
  >
  const problems = SOURCE_FIELDS.filter((field) => {
    const value = v[field]
    if (field === "type") return !(SOURCE_TYPES as readonly string[]).includes(value)
    if (field === "url") return value !== "" && !isPublicWebsite(value)
    if (field === "captured") return !(isDay(value) && value <= today)
    const [min, max] = LIMITS[field]
    return [...value].length < min || [...value].length > max
  })
  if (problems.length) return { problems }
  return {
    source: {
      ...v,
      type: v.type as ImportSource["type"],
      url: v.url ? safeExternalUrl(v.url) : null,
    },
    problems: [],
  }
}
