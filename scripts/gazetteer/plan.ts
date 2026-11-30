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
    prefix?: string
  }
  /** GeoNames' postal file: the column that holds the municipality's code, and a prefix to remove (LU "L-"). */
  postal?: { file: string; column: "admin1" | "admin2" | "admin3"; strip?: string }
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
  aliasCollisions: { ref: string; name: string; term: string }[]
  /** Aliases left out because they name a populated place of another municipality (GeoNames' Nijkerk: "Hoogland"). */
  aliasesMisleading: { ref: string; name: string; elsewhere: string }[]
  /** Places whose English name is not their local official name (an exonym: Ghent, The Hague), for review. */
  exonyms: { ref: string; name_en: string; local: string }[]
  /** Names still holding an administrative word after the affixes were removed, for review. */
  adminWords: { ref: string; name: string }[]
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
type AltName = { lang: string; name: string; preferred: boolean; short: boolean }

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
// Administrative affixes GeoNames writes around a municipality's name, in the languages it is read in ("Nijmegen
// Municipality", "Gemeente Amsterdam", "Ville d'Ettelbruck", "Gemeng Klierf", "Canton de Clervaux", typos included).
// "Stad"/"Stadt" only before a capital (CITY_BEFORE: "Stad Lëtzebuerg"), never in "Stad aan 't Haringvliet" or
// "Stadtbredimus".
const AFFIX_BEFORE =
  /^(?:(?:gemeente|municipality of|municipio de|comune di|commune de|ville de|gemeng|gemeinde|kanton|canton de)\s+|(?:commune|ville|canton) d['’]\s*)/iu
// Case-sensitive, so the next word must start with a capital: a separate rule (the one above ignores case).
const CITY_BEFORE = /^(?:Stad|Stadt)\s+(?=\p{Lu})/u
const AFFIX_AFTER =
  /[\s.,]*(?:\bmunicipalit\w*|\bmunicipalty|\(gemeente\)|\(municipality\)|\(commune\))\.?$/iu
// Words that, left in a name after that, mean an administrative unit rather than a town: the report lists them.
const ADMIN_WORDS =
  /\b(?:municipalit\w*|municipalty|gemeente|gemeinde|gemeng|communes?|cantons?|kantons?|comune|municipio|county|district)\b/iu

/** A name without the administrative words GeoNames puts around it (applied to every name read, any language). */
export function stripAffixes(name: string): string {
  let out = name.trim()
  for (let i = 0; i < 2; i++)
    out = out.replace(AFFIX_BEFORE, "").replace(CITY_BEFORE, "").replace(AFFIX_AFTER, "").trim()
  return out || name.trim()
}
const LEVEL = { ADM1: 0, ADM2: 1, ADM3: 2, ADM4: 3 } as const
const COLUMN = { admin1: 4, admin2: 6, admin3: 8 } as const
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
    aliasCollisions: [],
    aliasesMisleading: [],
    exonyms: [],
    adminWords: [],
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

  const all = tsv(read(config.places))
    .map(feature)
    .filter((f) => f.country === code)
    .map((f) => ({ ...f, name: stripAffixes(f.name), ascii: stripAffixes(f.ascii) }))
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
  const alternates = new Map<string, AltName[]>()
  const postOf = new Map<string, string[]>() // GeoNames' own postal codes of a feature ("post" alternate names)
  for (const [, id, lang = "", name = "", preferred, short, colloquial, historic] of tsv(
    read(config.alternateNames),
  )) {
    if (!id || !name) continue
    if (lang === "post") postOf.set(id, [...(postOf.get(id) ?? []), name])
    // A historic or colloquial name is never a place's name, nor an alias (GeoNames' isHistoric, isColloquial).
    if (PSEUDO.has(lang) || colloquial === "1" || historic === "1") continue
    const entry = {
      lang,
      name: stripAffixes(name),
      preferred: preferred === "1",
      short: short === "1",
    }
    alternates.set(id, [...(alternates.get(id) ?? []), entry])
  }
  const admin1 = new Map(tsv(read(config.admin1)).map((r) => [r[0]!, r[1]!]))

  // The seat, inside the municipality's own division (its admin codes, never a name alone): the populated place of its
  // name, by its own name or an alternate name (GeoNames lists Gent's city as a plain PPL, and The Hague's town with
  // "Den Haag" as an alternate), else the highest-ranked seat (PPLC, PPLG, PPLA, …, PPLA5). `named` says which.
  const inside = new Map<string, Feature[]>()
  const townsByName = new Map<string, Set<string>>() // a populated place's folded name → the municipalities it lies in
  for (const f of all)
    if (f.featureClass === "P") {
      inside.set(pathOf(f), [...(inside.get(pathOf(f)) ?? []), f])
      for (const key of [normalize(f.name), normalize(f.ascii)])
        townsByName.set(key, (townsByName.get(key) ?? new Set()).add(pathOf(f)))
    }
  const seatOf = (m: Feature): { seat?: Feature; named: boolean } => {
    const candidates = [...(inside.get(pathOf(m)) ?? [])].sort(
      (a, b) => b.population - a.population,
    )
    const own = normalize(m.name)
    const named = candidates.find(
      (p) =>
        normalize(p.name) === own ||
        (alternates.get(p.id) ?? []).some((n) => normalize(n.name) === own),
    )
    if (named) return { seat: named, named: true }
    const ranked = candidates
      .filter((p) => SEATS.includes(p.featureCode))
      .sort((a, b) => SEATS.indexOf(a.featureCode) - SEATS.indexOf(b.featureCode))[0]
    return { seat: ranked, named: false }
  }

  const areas = new Map<string, number>()
  const factor = { km2: 1, ha: 0.01, m2: 0.000001 }[config.landArea.unit]
  const absent = [config.landArea.code, config.landArea.area].filter(
    (c) => land[0] && !(c in land[0]),
  )
  if (absent.length)
    plan.problems.push(
      `the land-area file has no column ${absent.map((c) => `"${c}"`).join(" or ")}; its columns: ${Object.keys(land[0]!).join(", ")}`,
    )
  const twice = new Set<string>()
  for (const row of land) {
    const key = String(row[config.landArea.code] ?? "").trim()
    if (areas.has(key)) twice.add(key)
    if (key)
      areas.set(key, Number(String(row[config.landArea.area] ?? "").replace(",", ".")) * factor)
  }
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
  if (config.postal)
    for (const r of tsv(read(config.postal.file))) {
      if (r[0] !== code) continue
      const path = byCode.get(r[COLUMN[config.postal.column]] ?? "")
      if (path) addPostal(path, r[1]!)
      else {
        plan.postalUnmatched++
        const value = r[COLUMN[config.postal.column]] || "(empty)"
        const entry = plan.postalUnmatchedBy.find((u) => u.value === value)
        const example = `${r[1]} ${r[2] ?? ""}`.trim()
        if (entry) {
          entry.rows++
          if (entry.examples.length < 3) entry.examples.push(example)
        } else plan.postalUnmatchedBy.push({ value, rows: 1, examples: [example] })
      }
    }
  plan.postalUnmatchedBy.sort((a, b) => b.rows - a.rows || a.value.localeCompare(b.value, "en"))
  plan.postalUnmatchedBy.splice(15)

  const planned: PlannedPlace[] = []
  for (const m of municipalities) {
    const path = pathOf(m)
    const { seat, named } = seatOf(m)
    const own = alternates.get(m.id) ?? []
    // The seat speaks for the municipality's names only when it is the town of its name (not Sneek for Súdwest-Fryslân).
    const town = named && seat ? (alternates.get(seat.id) ?? []) : []
    const pickFrom = (list: AltName[], lang: string, preferredOnly = false) =>
      list
        .filter((n) => n.lang === lang && (!preferredOnly || (n.preferred && !n.short)))
        .sort(
          (a, b) => Number(b.preferred) - Number(a.preferred) || Number(a.short) - Number(b.short),
        )[0]?.name
    const languages =
      config.languages.byCode?.[codeOf(m)] ??
      config.languages.byRegion?.[m.admin[0]] ??
      config.languages.default
    // Official names: the municipality's own names, else its same-named town's, else (the first language) GeoNames'.
    const official: Record<string, string> = {}
    languages.forEach((lang, i) => {
      const name = pickFrom(own, lang) ?? pickFrom(town, lang) ?? (i === 0 ? m.name : undefined)
      if (name) official[lang] = name
    })
    const leave = (reason: string) => plan.leftOut.push({ ref: m.id, name: m.name, reason })
    if (!Object.keys(official).length) {
      leave("no official language is configured for its region, so it has no official name")
      continue
    }
    const area = areas.get(`${config.landArea.prefix ?? ""}${codeOf(m)}`)
    if (area === undefined) {
      leave(
        `no land area for code ${config.landArea.prefix ?? ""}${codeOf(m)} in ${config.landArea.file}`,
      )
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
    // The English name is the local official name, unless the town of the municipality's name has a distinct
    // preferred English name (an exonym: Ghent, The Hague); a municipality-level English name ("Nijmegen
    // Municipality", GeoNames' "Hoogland Municipality" on Nijkerk) never is. Exonyms are listed for review.
    const local = official[languages[0]!] ?? Object.values(official)[0]!
    const officialKeys = new Set(Object.values(official).map(normalize))
    const exonym = pickFrom(town, "en", true)
    const nameEn = exonym && !officialKeys.has(normalize(exonym)) ? exonym : local
    if (nameEn !== local) plan.exonyms.push({ ref: m.id, name_en: nameEn, local })
    const taken = [nameEn, ...Object.values(official)].find((n) => taxonomy.has(normalize(n)))
    if (taken) {
      leave(`"${taken}" is also the taxonomy term "${taxonomy.get(normalize(taken))}"`)
      continue
    }
    const keys = new Set([nameEn, ...Object.values(official)].map(normalize))
    const aliases: string[] = []
    const searchLanguages = new Set([...languages, "en", "nl", "fr", "de"])
    const seatNames = seat ? (alternates.get(seat.id) ?? []) : []
    for (const name of [
      m.ascii,
      ...(seat ? [seat.name, seat.ascii] : []),
      ...[...own, ...seatNames].filter((n) => searchLanguages.has(n.lang)).map((n) => n.name),
    ]) {
      const key = normalize(name)
      if (!key || keys.has(key)) continue
      keys.add(key)
      // Not misleading: a name of a populated place in another municipality, and of none in this one, is left out.
      const towns = townsByName.get(key)
      if (towns && !towns.has(path)) {
        plan.aliasesMisleading.push({ ref: m.id, name, elsewhere: [...towns].join(", ") })
        continue
      }
      if (taxonomy.has(key))
        plan.aliasCollisions.push({ ref: m.id, name, term: taxonomy.get(key)! })
      else aliases.push(name)
    }
    for (const name of new Set([nameEn, ...Object.values(official), ...aliases]))
      if (ADMIN_WORDS.test(name)) plan.adminWords.push({ ref: m.id, name })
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
      municipality: [...new Set(Object.values(official))].join(" / "),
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
    const name = /[a-z0-9]/i.test(p.name_en.normalize("NFD")) ? p.name_en : p.ascii
    const slug = newPlaceSlug(
      { name, region: p.region, country: p.country, sourceRef: p.source_ref },
      (s) => used.has(s),
    )
    used.add(slug)
    given.set(p.source_ref, slug)
  }
  return given
}
