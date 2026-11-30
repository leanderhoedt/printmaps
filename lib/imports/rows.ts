import { z } from "zod"

import { isPublicWebsite, safeExternalUrl } from "@/lib/external-link"
import { LOADER_MARK } from "@/lib/gazetteer-source"
import { messages } from "@/lib/messages"
import type { Country } from "@/lib/countries"
import {
  exactPlaces,
  findPlaceIn,
  labelOf,
  normalize,
  resolvePlace,
  type Places,
} from "@/lib/places"
import { EMAIL } from "@/lib/shops/contact-rules"
import { toE164 } from "@/lib/shops/phone"

import {
  IMPORT_FIELDS,
  MAX_BYTES,
  MAX_COLUMNS,
  MAX_ROWS,
  SOURCE_FIELDS,
  SOURCE_TYPES,
  type FileProblem,
  type ImportField,
  type Mapping,
  type Problem,
  type ProblemCode,
  type SourceField,
} from "./fields"

/*
 * Ticket 52 (FR-036, FR-054.3; TEST-SEAMS S10): reading a CSV file for the import's dry run. Pure: the file's text, the
 * column mapping, the gazetteer and the active terms in; each row's values and problems out. What only the atlas can
 * answer (duplicates, the place's postal codes and coverage area, erased values, "town only") is the database's, in
 * lib/imports/preview.ts. Nothing here or there writes.
 */

const MAX_CELL = 2048
const PROVISIONS = ["in_house", "outsourced", "unknown"] as const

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
  country: ["country", "country code", "land", "pays"],
  postal_code: ["postal code", "postcode", "zip", "zip code", "code postal"],
  website: ["website", "url", "site", "web", "site web", "site internet"],
  email: ["email", "e mail", "mail", "courriel"],
  phone: ["phone", "telephone", "tel", "telefoon"],
  description: ["description", "about", "beschrijving", "omschrijving"],
  lat: ["lat", "latitude", "breedtegraad"],
  lng: ["lng", "lon", "long", "longitude", "lengtegraad"],
  capabilities: ["capabilities", "specialties", "specialities", "processes"],
}

const HEADER_NAMES = Object.fromEntries(
  IMPORT_FIELDS.map((field) => [field, HEADERS[field].map(normalize)]),
) as Record<ImportField, string[]>

/** Each field's column by its header name; a column is used once, by the first field that names it. */
export function autoMapping(headers: string[]): Mapping {
  const names = headers.map(normalize)
  const taken = new Set<number>()
  return Object.fromEntries(
    IMPORT_FIELDS.map((field) => {
      const i = names.findIndex((name, i) => !taken.has(i) && HEADER_NAMES[field].includes(name))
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
  if (records[0]!.length > MAX_COLUMNS) return { problem: "wide" }
  if (records.length - 1 > MAX_ROWS) return { problem: "rows" }
  return { records }
}

/**
 * A cell a spreadsheet would run as a formula (OWASP's CSV injection: `=`, `+`, `-` or `@` first; a leading tab or line
 * break is trimmed away). Refused, never evaluated: the preview shows it as text and the row is not imported. The phone
 * and the coordinates are exempt (`+32 …`, `-3.7`): their own rules accept digits and punctuation only.
 */
const FORMULA = /^[=+\-@]/
const NUMERIC: ImportField[] = ["phone", "lat", "lng"]

/** A coordinate as a number, a decimal comma read as a point. */
const coordinate = (text: string) => {
  const value = text.replace(",", ".")
  return /^-?\d{1,3}(?:\.\d+)?$/.test(value) ? Number(value) : null
}

/** A row's country cell: an ISO code or the English name, as `countries` has them (geo-expansion ticket 08). */
const countryOf = (value: string, countries: readonly Country[]) =>
  countries.find((c) => c.code === value.toUpperCase() || normalize(c.name) === normalize(value))

/**
 * Reads every data row through the mapping. `terms`: the active terms an import may list, by id; `countries`: what a
 * row's `country` cell may name.
 */
export function readRows(
  records: string[][],
  mapping: Mapping,
  places: Places,
  terms: Map<string, string>,
  countries: readonly Country[] = [],
): ImportRow[] {
  return records.slice(1).map((record, index) => {
    const values: ImportRow["values"] = {}
    const problems: Problem[] = []
    const problem = (field: ImportField, code: ProblemCode, params?: Record<string, string>) =>
      problems.push({ field, code, ...(params ? { params } : {}) })
    for (const field of IMPORT_FIELDS) {
      const column = mapping[field]
      const value = column === null ? "" : (record[column] ?? "").trim()
      if (!value) continue
      values[field] = value
      if ([...value].length > MAX_CELL) problem(field, "cell_length")
      else if (!NUMERIC.includes(field) && FORMULA.test(value))
        problem(field, "formula", { sign: value[0]! })
    }
    const v = values
    const flagged = (field: ImportField) => problems.some((p) => p.field === field)

    if (!v.name) problem("name", "name_missing")
    else if (!flagged("name") && ([...v.name].length < 2 || [...v.name].length > 120))
      problem("name", "name_length")

    // Ticket 08: a country in the row restricts its place to that country.
    const country = v.country && !flagged("country") ? countryOf(v.country, countries) : undefined
    if (v.country && !flagged("country") && !country)
      problem("country", "country_unknown", { value: v.country })

    let place: string | null = null
    if (!v.place) problem("place", "place_missing")
    else if (!flagged("place") && !flagged("country")) {
      // A slug, name, alias or postal code; the start of a name only for a value that names no place.
      const found = country ? findPlaceIn(v.place, places, country.code) : null
      const exact = found ? (found.place ? [found.place] : []) : exactPlaces(v.place, places)
      const near = exact.length
        ? exact
        : (found?.suggestions ?? resolvePlace(v.place, places).suggestions)
      if (exact.length === 1) place = exact[0]!
      else if (near.length)
        // Every place the lookup gave (at most 20), most populous first, with where it is (ticket 03); a cell reads a
        // label back as its place.
        problem("place", "place_ambiguous", {
          value: v.place,
          places: near.map((slug) => labelOf(slug, places)).join(messages.lists.placeSeparator),
        })
      else if (country)
        problem("place", "place_unknown_in", { value: v.place, country: country.name })
      else problem("place", "place_unknown", { value: v.place })
    }

    const website = v.website && !flagged("website") ? safeExternalUrl(v.website) : null
    if (v.website && !flagged("website") && !(website && isPublicWebsite(v.website)))
      problem("website", "website", { value: v.website })
    if (v.email && !flagged("email") && !(EMAIL.test(v.email) && v.email.length <= 254))
      problem("email", "email", { value: v.email })
    // Read in the place's country (ticket 06); without a place the row is refused for it already, and its phone is
    // read once the place is.
    const where = place ? places.place(place) : undefined
    if (v.phone && !flagged("phone") && where && !toE164(v.phone, where.country))
      problem("phone", "phone", { value: v.phone, country: where.country_name })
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

/** A real calendar day as YYYY-MM-DD (JavaScript rolls 30 February over to March, so the date must read back the same). */
const isDay = (value: string) => {
  const day = new Date(`${value}T00:00:00Z`)
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(day.getTime()) &&
    day.toISOString().startsWith(value)
  )
}

/**
 * Today at UTC+3, YYYY-MM-DD, the latest time of any country in the rollout (ADR-0012 §1: summer time in Greece,
 * Cyprus, Finland, the Baltics, Bulgaria, Romania, Moldova and Ukraine): data obtained today there is never "later",
 * and Belgium's tomorrow is not accepted until late evening (geo-expansion ticket 08; migration 0056's import_apply
 * checks the same).
 */
export const latestToday = (now = new Date()) =>
  new Date(now.getTime() + 3 * 3_600_000).toISOString().slice(0, 10)

const text = (min: number, max: number) => z.string().trim().min(min).max(max)
/** The batch's source (lib/imports/fields.ts); `today` is YYYY-MM-DD, and the data cannot be obtained later. */
const sourceSchema = (today: string) =>
  z.object({
    name: text(2, 200),
    type: z.enum(SOURCE_TYPES),
    url: z.union([z.literal(""), z.string().trim().refine(isPublicWebsite)]).optional(),
    licence: text(2, 200),
    // The gazetteer loader's mark is reserved (migration 0052 refuses it from any other writer).
    acquisition: text(3, 500).refine((v) => v.toLowerCase() !== LOADER_MARK),
    captured: z
      .string()
      .trim()
      .refine((v) => isDay(v) && v <= today),
    attribution: text(2, 500),
    allowedUse: text(10, 2000),
  })
export type ImportSource = Omit<z.infer<ReturnType<typeof sourceSchema>>, "url"> & {
  url: string | null
}

/** The source as typed, or each field that breaks its rule, in the form's order. */
export function readSource(
  input: Partial<Record<SourceField, unknown>>,
  today: string,
): { source: ImportSource; invalid: [] } | { invalid: SourceField[] } {
  const parsed = sourceSchema(today).safeParse(input)
  if (!parsed.success) {
    const fields = new Set(parsed.error.issues.map((issue) => issue.path[0]))
    return { invalid: SOURCE_FIELDS.filter((f) => fields.has(f)) }
  }
  return {
    source: { ...parsed.data, url: parsed.data.url ? safeExternalUrl(parsed.data.url) : null },
    invalid: [],
  }
}
