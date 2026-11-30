// Geo-expansion ticket 04 (ADR-0012 §3–§5, D-084 §3–§5, docs/GAZETTEER.md "Update procedure"): the pure half of the
// gazetteer loader. It reads source files a manifest names (GeoNames places, alternate names, admin codes and postal
// codes; Natural Earth polygons; an official land-area table) and plans each country's places: no database, no
// network, no file system. load.ts verifies the files, reads the database and writes the plan in one transaction.
import { createHash } from "node:crypto"

import { newPlaceSlug, normalize } from "../../lib/places.ts"

/** "sha256:<hex>", "git-blob-sha1:<hex>" (a file at a git tag, as GitHub's API lists it) or null: not pinned yet. */
export type Checksum = string | null
export type SourceFile = { path: string; url: string; member?: string; checksum: Checksum }
export type Source = {
  name: string
  license: string
  licenseUrl: string
  attribution: string
  originUrl: string
  version: string
  files: SourceFile[]
}
export type CountryConfig = {
  /** The GeoNames feature code of a municipality (ADR-0012 §3: the smallest unit people write as their town). */
  level: "ADM1" | "ADM2" | "ADM3" | "ADM4"
  places: string
  alternateNames: string
  admin1: string
  /** English region names by admin1 code, where GeoNames' own would change an existing filter id (Belgium). */
  regions?: Record<string, string>
  /** English province names by admin2 code; without it the country's places have no province. */
  provinces?: Record<string, string>
  /**
   * Official languages (ISO 639-1): the default, by admin1 code, and by municipality code. GeoNames' own name stands
   * for the first when no alternate name in it exists.
   */
  languages: {
    default: string[]
    byRegion?: Record<string, string[]>
    byCode?: Record<string, string[]>
  }
  /** The one Natural Earth feature whose property `field` is `value`. */
  boundary: { file: string; field: string; value: string }
  /**
   * The official land-area table: the municipality's code (prefix + its GeoNames admin code) and its area. `csv` has a
   * header row, `json` is an OData answer (rows in `value`), `sqlite` a database file that `query` reads (load.ts).
   */
  landArea: {
    file: string
    format: "csv" | "json" | "sqlite"
    delimiter?: string
    query?: string
    code: string
    area: string
    unit: "km2" | "ha" | "m2"
    /**
     * The national statistics office's name of each municipality, and its language (CBS `Gemeentenaam_1` Dutch, ACT
     * `COMMUNE` French): the official name in that language only. The region's other official languages keep
     * GeoNames' names; GeoNames' name in that language becomes an alias. Without it, GeoNames' names are official.
     */
    name?: { column: string; language: string }
    prefix?: string
  }
  /**
   * GeoNames' postal file: the column that holds the municipality's code, and a prefix to remove (LU "L-").
   * `staleCodes` maps a merged municipality's old code, as "<admin1>.<code>" (the row's admin1 and joined column,
   * LU "EC.06" for Mompach), to its current municipality's code ("1006", Rosport-Mompach): ADR-0012 §3's explicit
   * mappings, applied before the name fallback.
   */
  postal?: {
    file: string
    column: "admin1" | "admin2" | "admin3"
    strip?: string
    staleCodes?: Record<string, string>
  }
  /**
   * Decisions for new places whose label an existing place of another source already has (owner §3: no silent
   * duplicate): by the new place's source_ref, `use` names the existing place that stands for it (it is not loaded),
   * `distinct` the existing place it is not (it is loaded). Without one, apply refuses the load.
   */
  existingPlaces?: Record<string, { use: string } | { distinct: string }>
  /**
   * Places whose reference point lies more than 25 km outside the country's polygon (load.ts LIMIT_M), by source_ref,
   * each with the reviewed reason it is still right (owner §4: a discrepancy that large is never silently permitted).
   */
  beyondBorder?: Record<string, string>
  /**
   * "Stad"/"Stadt" and the like, removed before a capital only where the country says so ("Stad Lëtzebuerg"); never by
   * default, since "Stadt Wehlen" and "Stad Delden" are names (ADR-0012 §3: explicit mappings).
   */
  cityPrefixes?: string[]
  /**
   * The owner's decisions on English names, by the municipality's GeoNames id (from the report's list of candidates):
   * the English name, or the local name to reject the candidates. Apply refuses while a candidate has no decision.
   */
  nameEn?: Record<string, string>
}
export type Manifest = {
  /** A labelled fixture extract: loads only into a local database. */
  fixture: boolean
  sources: Record<string, Source>
  countries: Record<string, CountryConfig>
}
/** A countries row, as the loader reads it (migration 0049). */
export type CountryRule = {
  code: string
  name_en: string
  postal_check: "place" | "review" | "format" | "none"
  postal_pattern: string | null
  postal_key: string | null
}
export type PlannedPlace = {
  source_ref: string
  /** GeoNames' ASCII name: an alias, and the slug's words when the English name has no Latin letter. */
  ascii: string
  name_en: string
  name_nl: string | null
  name_fr: string | null
  name_de: string | null
  official_names: Record<string, string>
  aliases: string[]
  municipality: string
  region: string | null
  region_code: string | null
  province: string | null
  postal_codes: string[]
  population: number | null
  lng: number
  lat: number
  /** Where the reference point comes from: the GeoNames point of the seat, or of the municipality itself. */
  point: "seat" | "municipality"
  land_area_km2: number
}
export type CountryPlan = {
  country: string
  /** Why the whole country is refused (no polygon, or several); empty: it can load. */
  problems: string[]
  places: PlannedPlace[]
  leftOut: { ref: string; name: string; reason: string }[]
  postalRefused: { code: string; reason: string }[]
  postalUnmatched: number
  /** The unmatched postal rows by the value of the joined column, most first, with a few examples each. */
  postalUnmatchedBy: { value: string; rows: number; examples: string[] }[]
  /** How many more such groups the report leaves out after the largest POSTAL_GROUPS. */
  postalUnmatchedHidden: number
  aliasCollisions: { ref: string; name: string; term: string }[]
  /** Aliases left out because they name a populated place of another municipality (GeoNames' Nijkerk: "Hoogland"). */
  aliasesMisleading: { ref: string; name: string; elsewhere: string }[]
  /** Places whose English name is not their local official name (an exonym: Ghent, The Hague), for review. */
  exonyms: {
    ref: string
    name_en: string
    local: string
    geonames: string | null
    /** GeoNames' English name of the town, the manifest's decision, or GeoNames' ASCII name (a non-Latin local name). */
    by: "GeoNames" | "manifest" | "ascii"
  }[]
  /** Names still holding an administrative word after the affixes were removed, for review. */
  adminWords: { ref: string; name: string }[]
  /** Places whose GeoNames name (affixes removed) is not the national official name: the national one is used. */
  nameDiffers: { ref: string; geonames: string; national: string }[]
  /**
   * Every usable English name of the town of the municipality's name (Latin, not historic, colloquial, short or
   * affixed, not the local name). "automatic": GeoNames prefers it on the town of exactly the official name; every
   * other one needs the owner's decision in nameEn ("decided"), or apply refuses ("decision needed").
   */
  englishCandidates: {
    ref: string
    name_en: string
    candidate: string
    status: "automatic" | "decided" | "decision needed"
  }[]
  /** Aliases left out as descriptions or administrative forms ("Wilz, chef-lieu de canton.", "Gemeng Keel"). */
  aliasesDropped: { ref: string; name: string; reason: string }[]
  /**
   * Postal rows whose stale code matched no municipality, joined by their place name to exactly one current town of
   * the row's admin1 within 10 km of the row's point (km: null when the row has none).
   */
  postalMatchedByName: { postal: string; place: string; town: string; km: number | null }[]
  /** Postal rows whose stale code the manifest's postal.staleCodes maps to a current municipality's code. */
  postalMatchedByMap: { postal: string; place: string; stale: string; code: string }[]
  boundary: { name: string; bbox: [number, number, number, number]; geometry: unknown } | null
}

// Licences reviewed for this use (ADR-0012 §3, D-084 §3): GeoNames (CC BY 4.0), Natural Earth (public domain) and
// official statistics under an open licence. Anything else is refused until it is reviewed and added here.
export const REVIEWED_LICENSES = ["CC BY 4.0", "Public domain", "CC0 1.0"]

/** Every reason the manifest's sources may not be loaded: licence, attribution, origin, version (fail closed). */
export function sourceProblems(manifest: Manifest): string[] {
  const problems: string[] = []
  const paths = new Set<string>()
  for (const [key, s] of Object.entries(manifest.sources)) {
    const where = `source "${key}"`
    if (!REVIEWED_LICENSES.includes(s.license?.trim()))
      problems.push(`${where}: licence "${s.license ?? ""}" is not a reviewed licence`)
    if (!s.attribution?.trim()) problems.push(`${where}: no attribution`)
    // CC BY asks to say the data was changed (ADR-0012 §3); the attribution carries it to the methodology page.
    else if (s.license?.trim().startsWith("CC BY") && !/\bchanged\b/i.test(s.attribution))
      problems.push(`${where}: the attribution does not say the data was changed`)
    if (!s.version?.trim()) problems.push(`${where}: no version`)
    for (const url of [s.originUrl, s.licenseUrl, ...s.files.map((f) => f.url)]) {
      if (!/^https:\/\/[^/]+\//.test(url ?? ""))
        problems.push(`${where}: "${url}" is not an https URL`)
      // No unreviewed OpenStreetMap import (ADR-0012 §3): an OSM source needs counsel and the OSM credit first.
      else if (/(^|\.)openstreetmap\.org$|(^|\.)osm\.org$/.test(new URL(url).hostname))
        problems.push(`${where}: OpenStreetMap data is not approved for the gazetteer`)
    }
    for (const f of s.files) {
      // The workflow writes each file at its path: a plain relative path, never out of its directory.
      if (!/^[A-Za-z0-9_-]+(\/[A-Za-z0-9_.-]+)+$/.test(f.path) || f.path.includes(".."))
        problems.push(`${where}: "${f.path}" is not a plain relative path`)
      if (paths.has(f.path)) problems.push(`${where}: "${f.path}" is listed twice`)
      paths.add(f.path)
    }
  }
  for (const [code, c] of Object.entries(manifest.countries)) {
    for (const file of [
      c.places,
      c.alternateNames,
      c.admin1,
      c.boundary.file,
      c.landArea.file,
      c.postal?.file,
    ])
      if (file && !paths.has(file)) problems.push(`country ${code}: "${file}" belongs to no source`)
    for (const [id, name] of Object.entries(c.nameEn ?? {})) {
      if (!/^[1-9][0-9]*$/.test(id))
        problems.push(`country ${code}: nameEn key "${id}" is not a GeoNames id`)
      else if (typeof name !== "string" || !isLatin(name.trim()))
        problems.push(`country ${code}: nameEn for ${id} is not a name in Latin script`)
    }
    if (c.landArea.name && !c.landArea.name.column?.trim())
      problems.push(`country ${code}: landArea.name has no column`)
    if (c.landArea.name && !/^[a-z]{2}$/.test(c.landArea.name.language ?? ""))
      problems.push(
        `country ${code}: landArea.name language "${c.landArea.name.language}" is not a two-letter language code`,
      )
    for (const [stale, target] of Object.entries(c.postal?.staleCodes ?? {})) {
      if (!/^[^.\s]+\.[^.\s]+$/.test(stale))
        problems.push(`country ${code}: postal.staleCodes key "${stale}" is not "<admin1>.<code>"`)
      else if (typeof target !== "string" || !target.trim())
        problems.push(
          `country ${code}: postal.staleCodes for "${stale}" names no municipality code`,
        )
    }
    for (const prefix of c.cityPrefixes ?? [])
      if (typeof prefix !== "string" || !/^\p{L}+$/u.test(prefix))
        problems.push(`country ${code}: cityPrefixes "${prefix}" is not one word`)
  }
  return problems
}

/** The source a file belongs to. */
export const sourceOf = (manifest: Manifest, path: string) =>
  Object.entries(manifest.sources).find(([, s]) => s.files.some((f) => f.path === path))?.[0]

/** Whether a file's bytes match its pinned checksum: "match", "changed", or "unpinned" (dry run only). */
export function checksumState(bytes: Buffer, pinned: Checksum): "match" | "changed" | "unpinned" {
  if (!pinned) return "unpinned"
  const [algorithm, value] = pinned.split(":")
  const actual =
    algorithm === "sha256"
      ? createHash("sha256").update(bytes).digest("hex")
      : algorithm === "git-blob-sha1"
        ? createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex")
        : null
  if (actual === null) throw new Error(`Unknown checksum algorithm in "${pinned}".`)
  return actual === value ? "match" : "changed"
}

export const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex")

/** Tab-separated rows (GeoNames), without empty lines and comment lines. */
export const tsv = (text: string) =>
  text
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("#"))
    .map((line) => line.replace(/\r$/, "").split("\t"))

/**
 * The rows of a land-area file in a text format: `csv` (a header row; the sources quote no delimiter) or `json` (an
 * OData answer, rows in `value`; CBS pads its codes with spaces). Values come back as trimmed text.
 */
export function landAreaRows(text: string, config: CountryConfig["landArea"]) {
  const trim = (v: unknown) =>
    String(v ?? "")
      .trim()
      .replace(/^"(.*)"$/, "$1")
      .trim()
  if (config.format === "json")
    return ((JSON.parse(text) as { value?: Record<string, unknown>[] }).value ?? []).map((row) =>
      Object.fromEntries(Object.entries(row).map(([k, v]) => [k, trim(v)])),
    )
  const delimiter = config.delimiter ?? ","
  const [head, ...rows] = text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim())
  const names = (head ?? "").split(delimiter).map(trim)
  return rows.map((r) => {
    const values = r.split(delimiter).map(trim)
    return Object.fromEntries(names.map((n, i) => [n, values[i] ?? ""]))
  })
}

type Feature = {
  id: string
  name: string
  ascii: string
  lat: number
  lng: number
  featureClass: string
  featureCode: string
  country: string
  admin: [string, string, string, string]
  population: number
}
const feature = (r: string[]): Feature => ({
  id: r[0]!,
  name: r[1]!,
  ascii: r[2]!,
  lat: Number(r[4]),
  lng: Number(r[5]),
  featureClass: r[6]!,
  featureCode: r[7]!,
  country: r[8]!,
  admin: [r[10] ?? "", r[11] ?? "", r[12] ?? "", r[13] ?? ""],
  population: Number(r[14]) || 0,
})
type AltName = {
  lang: string
  name: string
  preferred: boolean
  short: boolean
  historic: boolean
  colloquial: boolean
}

// GeoNames' pseudo-languages are codes and links, never names (dump readme: post, link, iata, icao, faac, abbr, …).
const PSEUDO = new Set([
  "post",
  "link",
  "iata",
  "icao",
  "faac",
  "fr_1793",
  "abbr",
  "wkdt",
  "unlc",
  "tcid",
  "phon",
  "piny",
])
// Seats of administrative divisions, the capital first (GeoNames feature codes).
const SEATS = ["PPLC", "PPLG", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLA5"]
// Current populated places (not historic PPLH, destroyed PPLW, abandoned PPLQ, sections PPLX, farm villages PPLF,
// localities PPLL): only these count as "a town elsewhere" for an alias.
const CURRENT_TOWNS = new Set(["PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLA5", "PPLC", "PPLG"])
// One list of the administrative words GeoNames writes around a municipality's (class A) name: each word, the words
// that join it before the name ("" for none: "Gemeente X"; "of": "Municipality of X"; "d'": "Ville d'X"), and whether
// it also follows the name ("X Municipality", "X (gemeente)"). The stripping and the review of leftover words are both
// built from it; `review: false` keeps a word out of the review ("ville" would flag "Belleville").
const ADMIN_AFFIXES: { word: string; joins?: string[]; after?: boolean; review?: boolean }[] = [
  { word: "municipalit\\p{L}*", joins: ["of", "de", "d'"], after: true },
  { word: "municipalty", after: true }, // GeoNames' misspelling, "Katwijk Municipalty"
  { word: "gemeente", joins: [""], after: true },
  { word: "gemeinde", joins: [""], after: true },
  { word: "gemeng", joins: [""] },
  { word: "commune", joins: ["de", "d'", ""], after: true },
  { word: "ville", joins: ["de", "d'"], review: false },
  { word: "kanton", joins: [""] },
  { word: "canton", joins: ["de", "d'", ""] },
]
// Never removed from a name; a name that holds one is listed for review, and an alias that does is dropped.
const REVIEW_ONLY = ["municipio", "comune", "county", "district"]
const AFFIX_PASSES = 2 // "Gemeente X Municipality": a prefix and a suffix, each found on its own pass
const linkPattern = (j: string) =>
  j === "" ? "\\s+" : j.endsWith("'") ? `\\s+${j.slice(0, -1)}['’]\\s*` : `\\s+${j}\\s+`
const AFFIX_BEFORE = new RegExp(
  `^(?:${ADMIN_AFFIXES.flatMap((a) => (a.joins ?? []).map((j) => a.word + linkPattern(j))).join("|")})`,
  "iu",
)
const AFFIX_AFTER = new RegExp(
  `[\\s.,]*(?:${ADMIN_AFFIXES.filter((a) => a.after)
    .flatMap((a) => [`(?<![\\p{L}\\p{N}])${a.word}`, `\\(${a.word}\\)`])
    .join("|")})\\.?$`,
  "iu",
)
const ADMIN_WORD = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${[
    ...ADMIN_AFFIXES.filter((a) => a.review !== false).map((a) => a.word),
    ...REVIEW_ONLY,
  ]
    .map((w) => `${w}s?`)
    .join("|")})(?![\\p{L}\\p{N}])`,
  "iu",
)

/**
 * Why a name is no alias, or null: a description (a comma before a lower-case word: "Wilz, chef-lieu de canton.",
 * "Katwijk, zh"), or an administrative form ("Gemeng Keel"). "Nuenen, Gerwen en Nederwetten" and "Washington, D.C."
 * stay: their comma comes before a capital.
 */
export function aliasRejection(name: string): string | null {
  if (/,\s*\p{Ll}/u.test(name)) return "a description, not a name"
  if (hasAdminWord(name)) return "holds an administrative word"
  return null
}

/** Whether a name still holds an administrative word, accents and case aside ("Município", "COMMUNES"). */
export const hasAdminWord = (name: string) =>
  ADMIN_WORD.test(name.normalize("NFD").replace(/\p{M}/gu, ""))

/**
 * An administrative feature's (class A) name without the words GeoNames puts around it, in any language and case.
 * `cityPrefixes` (the country's opt-in) also removes "Stad X" or "Stadt X", only before a capital letter.
 */
export function stripAffixes(name: string, cityPrefixes: readonly string[] = []): string {
  let out = name.trim()
  for (let pass = 0; pass < AFFIX_PASSES; pass++) {
    out = out.replace(AFFIX_BEFORE, "").replace(AFFIX_AFTER, "").trim()
    const first = out.match(/^(\S+)\s+(?=\p{Lu})/u)
    if (first && cityPrefixes.some((c) => c.toLowerCase() === first[1]!.toLowerCase()))
      out = out.slice(first[0].length)
  }
  return out || name.trim()
}

/** Whether every letter of a name is Latin script (an English name never is Greek or Cyrillic). */
const isLatin = (name: string) => /\p{L}/u.test(name) && !/[^\P{L}\p{Script=Latin}]/u.test(name)

/**
 * The one ASCII fallback: `name` when it fits `script`, else GeoNames' ASCII name. "latin" for an English name (Łódź
 * stays Łódź; Θεσσαλονίκη becomes Thessaloniki); "ascii" for a slug's words, letters ASCII spells once accents are
 * removed (Liège stays, Łódź becomes Lodz, as slugify would lose its Ł).
 */
export function nameIn(script: "latin" | "ascii", name: string, ascii: string) {
  const fits =
    script === "latin"
      ? isLatin(name)
      : /^[\x20-\x7e]+$/.test(name.normalize("NFD").replace(/\p{M}/gu, ""))
  return fits || !ascii.trim() ? name : ascii
}

/** A list's names in one language that may name a place (never historic or colloquial): preferred first, short last. */
const namesIn = (list: AltName[], lang: string) =>
  list
    .filter((n) => n.lang === lang && !n.historic && !n.colloquial)
    .sort((a, b) => Number(b.preferred) - Number(a.preferred) || Number(a.short) - Number(b.short))
const LEVEL = { ADM1: 0, ADM2: 1, ADM3: 2, ADM4: 3 } as const
const COLUMN = { admin1: 4, admin2: 6, admin3: 8 } as const
const POSTAL_GROUPS = 15 // unmatched postal rows: the largest groups the report lists
const POSTAL_EXAMPLES = 3 // and the example rows of each
const POSTAL_NAME_KM = 10 // a stale postal row joins a town of its name only this close to the row's point

/** The great-circle distance in km (haversine; the Earth as a sphere is close enough for 10 km). */
function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}
// Languages whose official names have their own column; any other goes into official_names.
const COLUMNS = { nl: "name_nl", fr: "name_fr", de: "name_de" } as const

/**
 * A postal code as the country's rule stores it on a place (migration 0051, postal_fits): upper case, no spaces, the
 * postal_key part when the whole code fits the pattern, else the code when it is exactly a key part. Null: refused.
 */
export function storedPostal(raw: string, rule: CountryRule, strip?: string): string | null {
  let code = raw.toUpperCase().replace(/\s/g, "")
  if (strip && code.startsWith(strip.toUpperCase())) code = code.slice(strip.length)
  if (
    rule.postal_check === "none" ||
    !rule.postal_pattern ||
    !/^[0-9A-Z]+(-[0-9A-Z]+)*$/.test(code)
  )
    return null
  if (!rule.postal_key) return new RegExp(rule.postal_pattern).test(code) ? code : null
  const key = (text: string) => text.match(new RegExp(rule.postal_key!))?.[0]
  if (new RegExp(rule.postal_pattern).test(code)) return key(code) ?? null
  return key(code) === code ? code : null
}

/** A GeoJSON geometry's bounding box [west, south, east, north], by a loop (a large polygon has too many points for
 * Math.min's arguments). */
export function bboxOf(coordinates: unknown): [number, number, number, number] {
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === "number") {
      box[0] = Math.min(box[0], c[0] as number)
      box[1] = Math.min(box[1], c[1] as number)
      box[2] = Math.max(box[2], c[0] as number)
      box[3] = Math.max(box[3], c[1] as number)
    } else if (Array.isArray(c)) for (const x of c) walk(x)
  }
  walk(coordinates)
  return box
}

/**
 * One country's places from its source files (`read`: a file's text by its manifest path; `land`: the land-area
 * table's rows, from landAreaRows or load.ts's SQLite reader).
 */
export function planCountry(
  code: string,
  config: CountryConfig,
  read: (path: string) => string,
  rule: CountryRule,
  taxonomy: Map<string, string>,
  land: Record<string, unknown>[],
): CountryPlan {
  const plan: CountryPlan = {
    country: code,
    problems: [],
    places: [],
    leftOut: [],
    postalRefused: [],
    postalUnmatched: 0,
    postalUnmatchedBy: [],
    postalUnmatchedHidden: 0,
    aliasCollisions: [],
    aliasesMisleading: [],
    exonyms: [],
    adminWords: [],
    nameDiffers: [],
    englishCandidates: [],
    aliasesDropped: [],
    postalMatchedByName: [],
    postalMatchedByMap: [],
    boundary: null,
  }

  // The polygon: exactly one feature (ADR-0012 §3), chosen by an explicit property, never by name.
  const inFile = (
    JSON.parse(read(config.boundary.file)) as {
      features: { properties: Record<string, unknown>; geometry: { coordinates: unknown } }[]
    }
  ).features
  const features = inFile.filter(
    (f) => f.properties[config.boundary.field] === config.boundary.value,
  )
  if (features.length !== 1) {
    // Name the features that could be meant, so the next dry run's report says which code to configure.
    const p = (f: (typeof inFile)[number], key: string) => String(f.properties[key] ?? "-")
    const candidates = inFile.filter((f) => {
      const v = f.properties
      return (
        [v.ISO_A2, v.ISO_A2_EH].includes(code) ||
        [v.ADM0_A3, v.SOV_A3, v.GU_A3, v.SU_A3, v.BRK_A3].includes(config.boundary.value) ||
        [v.ADMIN, v.SOVEREIGNT, v.GEOUNIT, v.NAME].includes(rule.name_en)
      )
    })
    const listed = candidates.slice(0, 20).map(
      (f) =>
        `"${p(f, "NAME")}" (TYPE ${p(f, "TYPE")}, ADM0_A3 ${p(f, "ADM0_A3")}, SOV_A3 ${p(f, "SOV_A3")}, GU_A3 ${p(f, "GU_A3")}, SU_A3 ${p(f, "SU_A3")}, BRK_A3 ${p(f, "BRK_A3")}, bbox ${bboxOf(
          f.geometry.coordinates,
        )
          .map((n) => n.toFixed(2))
          .join(",")})`,
    )
    plan.problems.push(
      `${features.length} Natural Earth features have ${config.boundary.field} = ${config.boundary.value}; exactly one is needed. ` +
        (listed.length
          ? `Candidates in ${config.boundary.file}: ${listed.join("; ")}`
          : `No feature of ${config.boundary.file} names ${code}, ${config.boundary.value} or ${rule.name_en}`),
    )
  } else {
    const feature = features[0]!
    plan.boundary = {
      name: String(feature.properties.NAME ?? feature.properties.NAME_EN ?? config.boundary.value),
      bbox: bboxOf(feature.geometry.coordinates),
      geometry: feature.geometry,
    }
  }

  // Affixes come off administrative features' (class A) names only, never a town's (class P).
  const strip = (name: string) => stripAffixes(name, config.cityPrefixes)
  const all = tsv(read(config.places))
    .map(feature)
    .filter((f) => f.country === code)
    .map((f) => (f.featureClass === "A" ? { ...f, name: strip(f.name), ascii: strip(f.ascii) } : f))
  const level = LEVEL[config.level]
  const codeOf = (f: Feature) => f.admin[level]!
  // The parent path and the municipality's own code: a seat must lie in the same division, not one of the same code.
  const pathOf = (f: Feature) => f.admin.slice(0, level + 1).join(".")
  const municipalities = all.filter(
    (f) => f.featureClass === "A" && f.featureCode === config.level && codeOf(f),
  )
  if (!municipalities.length)
    plan.problems.push(
      `no municipality (GeoNames feature code ${config.level}) in ${config.places}`,
    )
  const municipalityIds = new Set(municipalities.map((m) => m.id))
  for (const id of Object.keys(config.nameEn ?? {}))
    if (!municipalityIds.has(id))
      plan.problems.push(
        `the manifest's nameEn names ${id}, which is no municipality of ${config.places}`,
      )
  const alternates = new Map<string, AltName[]>()
  const postOf = new Map<string, string[]>() // GeoNames' own postal codes of a feature ("post" alternate names)
  for (const [, id, lang = "", name = "", preferred, short, colloquial, historic] of tsv(
    read(config.alternateNames),
  )) {
    if (!id || !name) continue
    if (lang === "post") postOf.set(id, [...(postOf.get(id) ?? []), name])
    if (PSEUDO.has(lang)) continue
    // Historic and colloquial names are kept with their flags: never a place's name, but possibly an alias.
    const entry: AltName = {
      lang,
      name,
      preferred: preferred === "1",
      short: short === "1",
      historic: historic === "1",
      colloquial: colloquial === "1",
    }
    alternates.set(id, [...(alternates.get(id) ?? []), entry])
  }
  const admin1 = new Map(tsv(read(config.admin1)).map((r) => [r[0]!, r[1]!]))

  // The seat, inside the municipality's own division (its admin codes, never a name alone): the current town of its
  // name, by its own name or an alternate name (GeoNames lists Gent's city as a plain PPL, and The Hague's town with
  // "Den Haag" as an alternate), else the highest-ranked seat (PPLC, PPLG, PPLA, …, PPLA5). `isNamesake` says which.
  const current = all // largest first
    .filter((f) => f.featureClass === "P" && CURRENT_TOWNS.has(f.featureCode))
    .sort((a, b) => b.population - a.population)
  const currentTowns = new Map<string, Feature[]>() // a current town's folded name or ASCII name → the towns
  for (const f of current)
    for (const key of new Set([normalize(f.name), normalize(f.ascii)]))
      currentTowns.set(key, [...(currentTowns.get(key) ?? []), f])
  const townsAt = Map.groupBy(current, pathOf)
  // The largest current town of the division whose main or ASCII name folds to `key`.
  const townNamed = (path: string, key: string) =>
    (currentTowns.get(key) ?? []).find((f) => pathOf(f) === path)
  const seatOf = (m: Feature): { seat?: Feature; isNamesake: boolean } => {
    const towns = townsAt.get(pathOf(m)) ?? []
    // By its main or ASCII name first; only then by an alternate that may name it (not historic or colloquial), so a
    // larger town whose historic name was the municipality's never takes the real town's place.
    const municipalityKey = normalize(m.name)
    const namesake =
      townNamed(pathOf(m), municipalityKey) ??
      towns.find((p) =>
        (alternates.get(p.id) ?? []).some(
          (n) => !n.historic && !n.colloquial && normalize(n.name) === municipalityKey,
        ),
      )
    if (namesake) return { seat: namesake, isNamesake: true }
    const ranked = towns
      .filter((p) => SEATS.includes(p.featureCode))
      .sort((a, b) => SEATS.indexOf(a.featureCode) - SEATS.indexOf(b.featureCode))[0]
    return { seat: ranked, isNamesake: false }
  }
  const landKey = (m: Feature) => `${config.landArea.prefix ?? ""}${codeOf(m)}`

  const areas = new Map<string, number>()
  const factor = { km2: 1, ha: 0.01, m2: 0.000001 }[config.landArea.unit]
  const nationalNames = new Map<string, string>()
  const absent = [
    config.landArea.code,
    config.landArea.area,
    config.landArea.name?.column ?? "",
  ].filter((c) => c && land[0] && !(c in land[0]))
  if (absent.length)
    plan.problems.push(
      `the land-area file has no column ${absent.map((c) => `"${c}"`).join(" or ")}; its columns: ${Object.keys(land[0]!).join(", ")}`,
    )
  const twice = new Set<string>()
  const unnamed: string[] = []
  for (const row of land) {
    const key = String(row[config.landArea.code] ?? "").trim()
    if (!key) continue
    if (areas.has(key)) twice.add(key)
    areas.set(key, Number(String(row[config.landArea.area] ?? "").replace(",", ".")) * factor)
    if (!config.landArea.name) continue
    const name = String(row[config.landArea.name.column] ?? "").trim()
    if (name) nationalNames.set(key, name)
    else unnamed.push(key)
  }
  // An official name is the national one or none: a blank name never falls back to GeoNames' (a damaged table).
  if (unnamed.length && !absent.length)
    plan.problems.push(
      `the land-area file has no name in column "${config.landArea.name!.column}" for ${unnamed.length} code(s) (${unnamed.slice(0, 5).join(", ")})`,
    )
  // One row per municipality, or the table means something else (by land type, by year): never pick one silently.
  if (twice.size)
    plan.problems.push(
      `the land-area file lists ${twice.size} code(s) more than once (${[...twice].slice(0, 5).join(", ")})`,
    )

  const postals = new Map<string, Set<string>>()
  const addPostal = (path: string, raw: string) => {
    const stored = storedPostal(raw, rule, config.postal?.strip)
    if (stored === null) {
      if (!plan.postalRefused.some((p) => p.code === raw))
        plan.postalRefused.push({ code: raw, reason: `does not fit ${rule.code}'s rule` })
      return
    }
    postals.set(path, (postals.get(path) ?? new Set()).add(stored))
  }
  const byCode = new Map(municipalities.map((m) => [codeOf(m), pathOf(m)]))
  const byPath = new Set(byCode.values())
  const staleCodes = config.postal?.staleCodes ?? {}
  for (const [stale, target] of Object.entries(staleCodes))
    if (!byCode.has(target))
      plan.problems.push(
        `the manifest's postal.staleCodes maps ${stale} to ${target}, which is no municipality code of ${config.places}`,
      )
  if (config.postal) {
    const joined = COLUMN[config.postal.column]
    const unmatched = new Map<string, { value: string; rows: number; examples: string[] }>()
    for (const r of tsv(read(config.postal.file))) {
      if (r[0] !== code) continue
      const path = byCode.get(r[joined] ?? "")
      if (path) {
        addPostal(path, r[1]!)
        continue
      }
      const stale = `${r[COLUMN.admin1]}.${r[joined]}`
      const mapped = staleCodes[stale]
      if (mapped && byCode.has(mapped)) {
        plan.postalMatchedByMap.push({ postal: r[1]!, place: r[2]!, stale, code: mapped })
        addPostal(byCode.get(mapped)!, r[1]!)
        continue
      }
      // A stale code (a merged municipality's, or none; ADR-0012 §3): the row's place name, if it is exactly one
      // current town of the row's admin1 within 10 km of the row's point (no point: admin1 alone), gives that town's
      // municipality (Hellevoetsluis, Hobscheid). Several or none: listed, never a guess.
      const [lat, lng] = [r[9], r[10]].map((v) => (v?.trim() ? Number(v) : NaN))
      const point = Number.isFinite(lat) && Number.isFinite(lng) ? { lat: lat!, lng: lng! } : null
      const towns = (currentTowns.get(normalize(r[2] ?? "")) ?? [])
        .filter((t) => t.admin[0] === r[COLUMN.admin1])
        .map((t) => ({ t, km: point && kmBetween(point, t) }))
        .filter(({ km }) => km === null || km <= POSTAL_NAME_KM)
      const town = towns.length === 1 && byPath.has(pathOf(towns[0]!.t)) ? towns[0]! : undefined
      if (town) {
        plan.postalMatchedByName.push({
          postal: r[1]!,
          place: r[2]!,
          town: `${town.t.name} (${town.t.id})`,
          km: town.km === null ? null : Math.round(town.km * 10) / 10,
        })
        addPostal(pathOf(town.t), r[1]!)
        continue
      }
      plan.postalUnmatched++
      const value = r[joined] || "(empty)"
      const group = unmatched.get(value) ?? { value, rows: 0, examples: [] }
      group.rows++
      // The row's place and every admin code, so the report shows why it found no municipality.
      if (group.examples.length < POSTAL_EXAMPLES)
        group.examples.push(
          `${r[1]} ${r[2] ?? ""} [${Object.entries(COLUMN)
            .map(([column, i]) => `${column} ${r[i] || "-"}`)
            .join(", ")}]`,
        )
      unmatched.set(value, group)
    }
    const groups = [...unmatched.values()].sort(
      (a, b) => b.rows - a.rows || a.value.localeCompare(b.value, "en"),
    )
    plan.postalUnmatchedBy = groups.slice(0, POSTAL_GROUPS)
    plan.postalUnmatchedHidden = Math.max(0, groups.length - POSTAL_GROUPS)
  }

  const planned: PlannedPlace[] = []
  for (const m of municipalities) {
    const path = pathOf(m)
    const { seat, isNamesake } = seatOf(m)
    // The municipality's own alternate names, its affixes removed (it is an administrative feature).
    const municipalityNames = (alternates.get(m.id) ?? []).map((n) => ({
      ...n,
      name: strip(n.name),
    }))
    // The seat speaks for the municipality's names only when it is the town of its name (not Sneek for Súdwest-Fryslân).
    // A town's alternate used for the municipality's name names the municipality: its affixes come off ("Gemeng Mamer"
    // on the town Mamer), and one that still holds an administrative word is skipped.
    const townNames = (isNamesake && seat ? (alternates.get(seat.id) ?? []) : [])
      .map((n) => ({ ...n, name: strip(n.name) }))
      .filter((n) => !hasAdminWord(n.name))
    const pickFrom = (list: AltName[], lang: string) => namesIn(list, lang)[0]?.name
    const languages =
      config.languages.byCode?.[codeOf(m)] ??
      config.languages.byRegion?.[m.admin[0]] ??
      config.languages.default
    // Official names (FR-054.1, D-085): the national statistics office's name in its own language only; the region's
    // other official languages from GeoNames: the municipality's own names, else its namesake town's (never historic
    // or colloquial, preferred first), else (the first language) GeoNames' own name. No language outside the region's.
    const official: Record<string, string> = {}
    const nationalLanguage = config.landArea.name?.language
    const national = nationalNames.get(landKey(m))
    languages.forEach((lang, i) => {
      const name =
        lang === nationalLanguage
          ? national
          : (pickFrom(municipalityNames, lang) ??
            pickFrom(townNames, lang) ??
            (i === 0 ? m.name : undefined))
      if (name) official[lang] = name
    })
    if (national && official[nationalLanguage!] && normalize(national) !== normalize(m.name))
      plan.nameDiffers.push({ ref: m.id, geonames: m.name, national })
    const leave = (reason: string) => plan.leftOut.push({ ref: m.id, name: m.name, reason })
    if (!Object.keys(official).length) {
      leave("no official language is configured for its region, so it has no official name")
      continue
    }
    const area = areas.get(landKey(m))
    if (area === undefined) {
      leave(`no land area for code ${landKey(m)} in ${config.landArea.file}`)
      continue
    }
    if (!(area > 0) || !Number.isFinite(area)) {
      leave(`land area ${area} km² is not a positive number`)
      continue
    }
    const point = seat ?? m
    // PostGIS would wrap latitude 95 to 85 without a word: an impossible point is left out, never moved.
    if (!(Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180)) {
      leave(`reference point (${point.lat}, ${point.lng}) is not a coordinate`)
      continue
    }
    // The English name (FR-039, FR-054.1, D-085). Candidates: the usable English names (Latin, not historic,
    // colloquial, short or affixed, not the local name) of the town of exactly the official name and of the namesake
    // town. Only GeoNames' preferred one on the town of exactly the official name is taken by itself (Gent: Ghent);
    // every other candidate needs the owner's decision in nameEn, an English name or the local name to reject it (The
    // Hague, found for "'s-Gravenhage" through "Den Haag"), and apply refuses until then. Without either: the local
    // official name in Latin script, else GeoNames' ASCII name. Never a municipality's label ("Hoogland Municipality").
    const officialNames = Object.values(official)
    const local = official[nationalLanguage ?? languages[0]!] ?? officialNames[0]!
    const englishOf = (town?: Feature) =>
      namesIn(town ? (alternates.get(town.id) ?? []) : [], "en").filter(
        (n) => !n.short && isLatin(n.name) && !hasAdminWord(n.name),
      )
    const exactTown = townNamed(path, normalize(local))
    const automatic = englishOf(exactTown).find((n) => n.preferred)?.name
    const candidates = new Map(
      [...englishOf(exactTown), ...englishOf(isNamesake ? seat : undefined)]
        .filter((n) => normalize(n.name) !== normalize(local))
        .map((n) => [normalize(n.name), n.name]),
    )
    const decided = config.nameEn?.[m.id]?.trim()
    const nameEn = decided || automatic || nameIn("latin", local, m.ascii)
    for (const candidate of candidates.values())
      plan.englishCandidates.push({
        ref: m.id,
        name_en: nameEn,
        candidate,
        status: decided ? "decided" : candidate === automatic ? "automatic" : "decision needed",
      })
    if (!isLatin(nameEn)) {
      leave(
        "no English name in Latin script (no town's English name, no Latin official name, no ASCII name)",
      )
      continue
    }
    if (decided || normalize(nameEn) !== normalize(local))
      plan.exonyms.push({
        ref: m.id,
        name_en: nameEn,
        local,
        geonames: automatic ?? null,
        by: decided ? "manifest" : automatic ? "GeoNames" : "ascii",
      })
    const names = [nameEn, ...officialNames]
    const taken = names.find((n) => taxonomy.has(normalize(n)))
    if (taken) {
      leave(`"${taken}" is also the taxonomy term "${taxonomy.get(normalize(taken))}"`)
      continue
    }
    const keys = new Set(names.map(normalize))
    const dropped = new Set<string>()
    const aliases: string[] = []
    const searchLanguages = new Set([...languages, "en", "nl", "fr", "de"])
    const seatNames = seat ? (alternates.get(seat.id) ?? []) : []
    for (const name of [
      m.ascii,
      m.name,
      ...(seat ? [seat.name, seat.ascii] : []),
      ...[...municipalityNames, ...seatNames]
        .filter((n) => searchLanguages.has(n.lang))
        .map((n) => n.name),
    ]) {
      const key = normalize(name)
      if (!key || keys.has(key) || dropped.has(name)) continue
      // Checked before its key is taken: a dropped description never hides a usable alias of the same key.
      const rejected = aliasRejection(name)
      if (rejected) {
        dropped.add(name)
        plan.aliasesDropped.push({ ref: m.id, name, reason: rejected })
        continue
      }
      keys.add(key)
      // Not misleading: a name of a current town in another municipality, and of none in this one, is left out.
      const elsewhere = new Set((currentTowns.get(key) ?? []).map(pathOf))
      if (elsewhere.size && !elsewhere.has(path)) {
        plan.aliasesMisleading.push({ ref: m.id, name, elsewhere: [...elsewhere].join(", ") })
        continue
      }
      if (taxonomy.has(key))
        plan.aliasCollisions.push({ ref: m.id, name, term: taxonomy.get(key)! })
      else aliases.push(name)
    }
    for (const name of new Set([...names, ...aliases]))
      if (hasAdminWord(name)) plan.adminWords.push({ ref: m.id, name })
    for (const raw of [...(postOf.get(m.id) ?? []), ...(seat ? (postOf.get(seat.id) ?? []) : [])])
      addPostal(path, raw)
    planned.push({
      source_ref: m.id,
      ascii: m.ascii,
      name_en: nameEn,
      name_nl: official.nl ?? null,
      name_fr: official.fr ?? null,
      name_de: official.de ?? null,
      official_names: Object.fromEntries(
        Object.entries(official).filter(([lang]) => !(lang in COLUMNS)),
      ),
      aliases,
      municipality: [...new Set(officialNames)].join(" / "),
      region: config.regions?.[m.admin[0]] ?? admin1.get(`${code}.${m.admin[0]}`) ?? null,
      region_code: m.admin[0] || null,
      province: config.provinces ? (config.provinces[m.admin[1]] ?? null) : null,
      postal_codes: [...(postals.get(path) ?? [])].sort(),
      population: Math.max(m.population, seat?.population ?? 0) || null,
      lng: point.lng,
      lat: point.lat,
      point: seat ? "seat" : "municipality",
      land_area_km2: Math.round(area * 1000) / 1000,
    })
  }
  plan.places = planned.sort((a, b) => a.source_ref.localeCompare(b.source_ref, "en"))
  return plan
}

/**
 * The labels (English name and region, as search folds them) that several places of one country share: one label, one
 * qualified name, one place page title (ticket 03's limit). load.ts gives it the database's places and the load's new
 * ones together.
 */
export function sharedLabels(places: { place: string; name: string; region: string | null }[]) {
  const labels = new Map<string, { label: string; places: string[] }>()
  for (const p of places) {
    const key = `${normalize(p.name)}|${normalize(p.region ?? "")}`
    const label = labels.get(key) ?? {
      label: [p.name, p.region].filter(Boolean).join(", "),
      places: [],
    }
    labels.set(key, { ...label, places: [...label.places, p.place] })
  }
  return [...labels.values()].filter((l) => l.places.length > 1)
}

/**
 * Slugs for the places a load inserts (ADR-0012 §5, newPlaceSlug): the most populous first, so Paris, France keeps
 * `paris`; checked against every slug in the database and every slug given earlier in the load.
 */
export function assignSlugs(
  places: (Pick<PlannedPlace, "source_ref" | "name_en" | "ascii" | "region" | "population"> & {
    country: string
  })[],
  existing: Set<string>,
): Map<string, string> {
  const given = new Map<string, string>()
  const used = new Set(existing)
  const order = [...places].sort(
    (a, b) =>
      (b.population ?? 0) - (a.population ?? 0) || a.source_ref.localeCompare(b.source_ref, "en"),
  )
  for (const p of order) {
    const name = nameIn("ascii", p.name_en, p.ascii)
    const slug = newPlaceSlug(
      { name, region: p.region, country: p.country, sourceRef: p.source_ref },
      (s) => used.has(s),
    )
    used.add(slug)
    given.set(p.source_ref, slug)
  }
  return given
}
