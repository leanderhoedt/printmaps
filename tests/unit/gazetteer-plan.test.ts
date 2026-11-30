import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import {
  aliasRejection,
  assignSlugs,
  checksumState,
  landAreaRows,
  planCountry,
  sharedLabels,
  hasAdminWord,
  sourceProblems,
  stripAffixes,
  storedPostal,
  type CountryRule,
  type Manifest,
} from "../../scripts/gazetteer/plan"

// Geo-expansion ticket 04 (ADR-0012 §3–§5, D-084 §3–§5): the pure half of the gazetteer loader, on the labelled
// fixture extract in tests/fixtures/gazetteer (hand-written in GeoNames', Natural Earth's and the statistical offices'
// formats; its README says what is real and what is approximate).
const DIR = "tests/fixtures/gazetteer"
const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8")) as Manifest
const read = (path: string) => readFileSync(`${DIR}/${path}`, "utf8")
const RULES: Record<string, CountryRule> = {
  BE: {
    code: "BE",
    name_en: "Belgium",
    postal_check: "place",
    postal_pattern: "^[0-9]{4}$",
    postal_key: null,
  },
  NL: {
    code: "NL",
    name_en: "Netherlands",
    postal_check: "place",
    postal_pattern: "^([0-9]{4})([A-Z]{2})$",
    postal_key: "^[0-9]{4}",
  },
  LU: {
    code: "LU",
    name_en: "Luxembourg",
    postal_check: "place",
    postal_pattern: "^[0-9]{4}$",
    postal_key: null,
  },
}
const land = (code: string) =>
  landAreaRows(read(manifest.countries[code]!.landArea.file), manifest.countries[code]!.landArea)
const plan = (code: string, taxonomy = new Map<string, string>()) =>
  planCountry(code, manifest.countries[code]!, read, RULES[code]!, taxonomy, land(code))
const place = (code: string, ref: string) => plan(code).places.find((p) => p.source_ref === ref)
/** A GeoNames row (19 columns) and an alternate-name row (10), for rules the fixture files do not show. */
const geoname = (cols: Record<number, string>) =>
  Array.from({ length: 19 }, (_, i) => cols[i] ?? (i === 14 ? "0" : "")).join("\t")
const alternate = (id: string, gid: string, lang: string, name: string, flags = "") =>
  [
    id,
    gid,
    lang,
    name,
    flags.includes("p") ? "1" : "",
    flags.includes("s") ? "1" : "",
    flags.includes("c") ? "1" : "",
    flags.includes("h") ? "1" : "",
    "",
    "",
  ].join("\t")
/** The plan of `code` with rows appended to its files (path → rows). */
const planWith = (
  code: string,
  extra: Record<string, string[]>,
  landRows: Record<string, unknown>[] = [],
) =>
  planCountry(
    code,
    manifest.countries[code]!,
    (path) => (extra[path] ? `${read(path)}${extra[path]!.join("\n")}\n` : read(path)),
    RULES[code]!,
    new Map(),
    [...land(code), ...landRows],
  )

describe("sources: licence and attribution fail closed", () => {
  it("accepts the fixture manifest", () => {
    expect(sourceProblems(manifest)).toEqual([])
  })

  it("refuses a source without attribution, with an unreviewed licence, without a version or from OpenStreetMap", () => {
    const broken: Manifest = structuredClone(manifest)
    broken.sources.geonames!.attribution = " "
    broken.sources.naturalEarth!.license = "ODbL 1.0"
    broken.sources.naturalEarth!.originUrl = "https://www.openstreetmap.org/"
    broken.sources.statbel!.version = ""
    expect(sourceProblems(broken)).toEqual([
      'source "geonames": no attribution',
      'source "naturalEarth": licence "ODbL 1.0" is not a reviewed licence',
      'source "naturalEarth": OpenStreetMap data is not approved for the gazetteer',
      'source "statbel": no version',
    ])
  })

  it("refuses an English-name decision that is not a GeoNames id and a Latin name, and a malformed city prefix", () => {
    const broken: Manifest = structuredClone(manifest)
    broken.countries.NL!.nameEn = { gent: "Ghent", "2747373": "", "2759794": "Άμστερνταμ" }
    broken.countries.LU!.cityPrefixes = ["Stad", "", "Stad de"]
    // Integer-like ids come first in an object, as JSON.parse keeps them.
    expect(sourceProblems(broken)).toEqual([
      "country NL: nameEn for 2747373 is not a name in Latin script",
      "country NL: nameEn for 2759794 is not a name in Latin script",
      'country NL: nameEn key "gent" is not a GeoNames id',
      'country LU: cityPrefixes "" is not one word',
      'country LU: cityPrefixes "Stad de" is not one word',
    ])
  })

  it("refuses a country file that belongs to no source", () => {
    const broken: Manifest = structuredClone(manifest)
    broken.countries.BE!.landArea.file = "elsewhere/be.csv"
    expect(sourceProblems(broken)).toEqual(['country BE: "elsewhere/be.csv" belongs to no source'])
  })
})

describe("checksums", () => {
  const bytes = Buffer.from("geonameid\tname\n")
  it("match, change, or are not pinned yet", () => {
    // Computed independently (shasum -a 256; git's blob hash, as GitHub's tree API lists a file at a tag).
    expect(
      checksumState(
        bytes,
        "sha256:4dec493cbf201abb0740572fb475e15912974f89aa2dd82d285009a4166f945f",
      ),
    ).toBe("match")
    expect(checksumState(bytes, `sha256:${"0".repeat(64)}`)).toBe("changed")
    expect(checksumState(bytes, "git-blob-sha1:30d2c1abbac7e5d569718a4879d0a354bd607d2e")).toBe(
      "match",
    )
    expect(
      checksumState(
        Buffer.from("geonameid\tname\r\n"),
        "git-blob-sha1:30d2c1abbac7e5d569718a4879d0a354bd607d2e",
      ),
    ).toBe("changed")
    expect(checksumState(bytes, null)).toBe("unpinned")
  })
  it("verify every fixture file against the manifest", () => {
    for (const source of Object.values(manifest.sources))
      for (const file of source.files)
        expect(checksumState(readFileSync(`${DIR}/${file.path}`), file.checksum), file.path).toBe(
          "match",
        )
  })
})

describe("postal codes as the country's rule stores them (postal_fits, migration 0051)", () => {
  it("keeps NL's key part, BE's four digits, removes LU's prefix, and refuses anything else", () => {
    expect(storedPostal("3011 AB", RULES.NL!)).toBe("3011")
    expect(storedPostal("3011", RULES.NL!)).toBe("3011")
    expect(storedPostal("9000", RULES.BE!)).toBe("9000")
    expect(storedPostal("L-1009", RULES.LU!, "L-")).toBe("1009")
    expect(storedPostal("L-1009", RULES.LU!)).toBeNull()
    expect(storedPostal("90000", RULES.BE!)).toBeNull()
    expect(storedPostal("12AB", RULES.NL!)).toBeNull()
    expect(
      storedPostal("1000", { ...RULES.BE!, postal_check: "none", postal_pattern: null }),
    ).toBeNull()
  })
})

describe("slugs of new places (newPlaceSlug, ADR-0012 §5)", () => {
  it("give the plain name to the most populous, then region and country, then the source id", () => {
    const slugs = assignSlugs(
      [
        {
          source_ref: "2",
          name_en: "Bergen",
          ascii: "Bergen",
          region: "Limburg",
          population: 13_000,
          country: "NL",
        },
        {
          source_ref: "1",
          name_en: "Bergen",
          ascii: "Bergen",
          region: "North Holland",
          population: 30_000,
          country: "NL",
        },
        {
          // A Latin English name with letters ASCII cannot spell: the slug's words come from GeoNames' ASCII name.
          source_ref: "3",
          name_en: "Łódź",
          ascii: "Lodz",
          region: null,
          population: null,
          country: "PL",
        },
        {
          source_ref: "4",
          name_en: "Liège",
          ascii: "Liege",
          region: null,
          population: null,
          country: "BE",
        },
      ],
      new Set(["ghent", "bergen-limburg-nl"]),
    )
    expect(Object.fromEntries(slugs)).toEqual({
      "1": "bergen",
      "2": "bergen-2",
      "3": "lodz",
      "4": "liege",
    })
  })
})

describe("planning a country from GeoNames, Natural Earth and a land-area table", () => {
  it("makes Ghent a place of its municipality, with the city's point, names, postal codes and land area", () => {
    expect(place("BE", "2797657")).toEqual({
      source_ref: "2797657",
      ascii: "Gent",
      name_en: "Ghent",
      name_nl: "Gent",
      name_fr: null,
      name_de: null,
      official_names: {},
      aliases: ["Gand"],
      municipality: "Gent",
      region: "Flemish Region",
      region_code: "VLG",
      province: "East Flanders",
      postal_codes: [
        "9000",
        "9030",
        "9031",
        "9032",
        "9040",
        "9041",
        "9042",
        "9050",
        "9051",
        "9052",
      ],
      population: 263927,
      lng: 3.71667,
      lat: 51.05,
      point: "seat",
      land_area_km2: 156.18,
    })
  })

  it("keeps Belgium's region names and gives each municipality its official languages only", () => {
    expect(place("BE", "90053053")).toMatchObject({
      name_en: "Mons",
      name_fr: "Mons",
      name_nl: null,
      aliases: ["Bergen"],
      region: "Walloon Region",
      province: "Hainaut",
    })
    // Its historic French name may be an alias (GeoNames' isHistoric), never its name.
    expect(place("BE", "90063023")).toMatchObject({
      name_de: "Eupen",
      name_fr: null,
      aliases: ["Néau"],
    })
    expect(place("BE", "90021009")).toMatchObject({
      name_en: "Ixelles",
      name_fr: "Ixelles",
      name_nl: "Elsene",
      municipality: "Ixelles / Elsene",
      region: "Brussels-Capital Region",
      province: null,
      postal_codes: ["1050"],
    })
  })

  it("takes the seat's point and names where the municipality has no town of its name (Voeren)", () => {
    expect(place("BE", "90073109")).toMatchObject({
      lng: 5.7614,
      lat: 50.7603,
      point: "seat",
      aliases: ["'s-Gravenvoeren", "Fourons", "Fouron-le-Comte"],
    })
  })

  it("leaves out a municipality without a land area and lists it, without blocking the others", () => {
    const be = plan("BE")
    expect(be.problems).toEqual([])
    expect(be.leftOut).toEqual([
      {
        ref: "90063048",
        name: "Lontzen",
        reason: "no land area for code 63048 in landarea/be-statbel.csv",
      },
    ])
    expect(be.places.map((p) => p.source_ref)).toEqual([
      "2797657",
      "90012025",
      "90013002",
      "90021009",
      "90053053",
      "90063023",
      "90063040",
      "90073109",
    ])
    // 1000, Brussels' code: not in the extract; its place name names no town of the extract either.
    expect(be.postalUnmatched).toBe(1)
  })

  it("reads Dutch municipalities without their 'Gemeente' prefix, and CBS land areas in hectares", () => {
    expect(place("NL", "2759793")).toMatchObject({
      name_en: "Amsterdam",
      name_nl: "Amsterdam",
      region: "North Holland",
      region_code: "07",
      province: null,
      postal_codes: ["1011", "1012"],
      land_area_km2: 164.94,
      aliases: [],
    })
    // The official name from CBS's Gemeentenaam, not GeoNames' and not the town's: "Bergen (NH.)", "Bergen (L.)".
    expect(place("NL", "90000373")).toMatchObject({
      name_en: "Bergen (NH.)",
      name_nl: "Bergen (NH.)",
      region: "North Holland",
    })
    expect(place("NL", "90000893")).toMatchObject({
      name_en: "Bergen (L.)",
      name_nl: "Bergen (L.)",
      region: "Limburg",
    })
    expect(place("NL", "90001900")).toMatchObject({
      name_en: "Súdwest-Fryslân",
      official_names: {}, // CBS gives one official name; GeoNames' Frisian one is the same
      aliases: ["Sneek", "Snits"],
      lng: 5.65889,
      point: "seat",
    })
  })

  it("removes administrative affixes in every language, and never from a real name", () => {
    expect(
      [
        "Nijmegen Municipality",
        "Katwijk Municipalty",
        "Ameland Municipalitye",
        "Groningen. Municipality",
        "Kaag en Braassem  Municipality",
        "Municipality of Delft",
        "Gemeente Den Haag",
        "Leiden (gemeente)",
        "Commune de Mons",
        "Ville d'Ettelbruck",
        "Canton de Clervaux",
        "Kanton Wiltz",
        "Gemeng Klierf",
        "Gemeinde Ulflingen",
        "Tapdorf (Gemeinde)",
        "Commune Tapville",
        "Municipalité de Tapville",
        "GEMEENTE AMSTERDAM",
      ].map((name) => stripAffixes(name)),
    ).toEqual([
      "Nijmegen",
      "Katwijk",
      "Ameland",
      "Groningen",
      "Kaag en Braassem",
      "Delft",
      "Den Haag",
      "Leiden",
      "Mons",
      "Ettelbruck",
      "Clervaux",
      "Wiltz",
      "Klierf",
      "Ulflingen",
      "Tapdorf",
      "Tapville",
      "Tapville",
      "AMSTERDAM",
    ])
    for (const name of [
      "Stadt Wehlen", // a German town: "Stad"/"Stadt" is no affix unless the country opts in
      "Stad Delden",
      "Stad Lëtzebuerg",
      "Stad aan 't Haringvliet",
      "Stadtbredimus",
      "Gemeentehuis",
      "Canton",
      "Ixelles - Elsene",
    ])
      expect(stripAffixes(name)).toBe(name)
  })

  it("removes Stad or Stadt only where the country opts in, and only before a capital", () => {
    const city = manifest.countries.LU!.cityPrefixes!
    expect(city).toEqual(["Stad", "Stadt"])
    expect(stripAffixes("Stad Lëtzebuerg", city)).toBe("Lëtzebuerg")
    expect(stripAffixes("Stadt Luxemburg", city)).toBe("Luxemburg")
    expect(stripAffixes("STAD LËTZEBUERG", city)).toBe("LËTZEBUERG")
    expect(stripAffixes("Stad aan 't Haringvliet", city)).toBe("Stad aan 't Haringvliet")
    expect(stripAffixes("Stadtbredimus", city)).toBe("Stadtbredimus")
  })

  it("flags administrative words whatever their accents or case, from the same list the stripping uses", () => {
    for (const name of [
      "Município de Tapópolis",
      "Tapville Municipalité",
      "COMMUNES RÉUNIES",
      "Kantons",
      "Tap County",
    ])
      expect(hasAdminWord(name), name).toBe(true)
    for (const name of ["Gemeentehuis", "Villeneuve", "Stadt Wehlen", "Den Haag"])
      expect(hasAdminWord(name), name).toBe(false)
  })

  it("never strips a town's (class P) names: a town's affixed alternate is dropped as an alias, not rewritten", () => {
    const voeren = planWith("BE", {
      "geonames/alternatenames/BE.txt": [
        alternate("88000001", "90073209", "fr", "Commune de Fouron-Saint-Pierre"),
      ],
    })
    const aliases = voeren.places.find((p) => p.source_ref === "90073109")?.aliases
    expect(aliases).not.toContain("Commune de Fouron-Saint-Pierre")
    expect(aliases).not.toContain("Fouron-Saint-Pierre") // never turned into another name
    expect(voeren.aliasesDropped).toEqual([
      {
        ref: "90073109",
        name: "Commune de Fouron-Saint-Pierre",
        reason: "holds an administrative word",
      },
    ])
    expect(voeren.adminWords).toEqual([])
  })

  it("names a place by its municipality's official name, not a municipality-level English label", () => {
    // GeoNames' preferred English name of Utrecht's municipality is "Utrecht Municipality": only an affixed form.
    expect(place("NL", "90000344")).toMatchObject({ name_en: "Utrecht", name_nl: "Utrecht" })
    // GeoNames labels Gemeente Nijkerk "Hoogland Municipality"; Hoogland is a village of Amersfoort, so neither its
    // name nor an alias: listed as misleading.
    const nl = plan("NL")
    expect(place("NL", "2750064")).toMatchObject({
      name_en: "Nijkerk",
      name_nl: "Nijkerk",
      aliases: [],
    })
    expect(nl.aliasesMisleading).toEqual([
      { ref: "2750064", name: "Hoogland", elsewhere: "09.0307" },
    ])
    // "Canton de Clervaux" is the commune Clervaux (ACT's COMMUNE); GeoNames' "Gemeng Klierf" gives an alias.
    expect(place("LU", "90000501")).toMatchObject({
      name_en: "Clervaux",
      name_fr: "Clervaux",
      name_de: null,
      official_names: {},
      aliases: ["Klierf"],
    })
  })

  it("takes an English name only when GeoNames prefers it on the town of exactly the official name", () => {
    // CBS names GM0518 "'s-Gravenhage". The town "The Hague" is found for the point by its Dutch alternate "Den Haag",
    // never for the English name: that stays the official name, and "The Hague" is listed for the owner's decision.
    expect(place("NL", "90000518")).toMatchObject({
      name_en: "'s-Gravenhage",
      name_nl: "'s-Gravenhage",
      aliases: ["Den Haag", "The Hague", "La Haye"],
      lng: 4.29861,
      point: "seat",
    })
    const nl = plan("NL")
    expect(nl.exonyms).toEqual([])
    expect(nl.englishCandidates).toEqual([
      { ref: "90000518", name_en: "'s-Gravenhage", candidate: "The Hague" },
    ])
    // Gent's town is exactly "Gent", and GeoNames prefers "Ghent".
    expect(plan("BE").exonyms).toEqual([
      { ref: "2797657", name_en: "Ghent", local: "Gent", geonames: "Ghent", by: "GeoNames" },
    ])
    // A town's English name GeoNames does not prefer is not taken (Mons' "Mons" is the local name anyway).
    expect(place("BE", "90053053")?.name_en).toBe("Mons")
  })

  it("takes the official name from the national statistics table, keeps GeoNames' names as aliases, and lists differences", () => {
    expect(plan("NL").nameDiffers).toEqual([
      { ref: "90000518", geonames: "Den Haag", national: "'s-Gravenhage" },
    ])
    expect(place("LU", "2960317")).toMatchObject({
      name_en: "Luxembourg",
      name_fr: "Luxembourg",
      name_de: null,
      official_names: {},
      municipality: "Luxembourg",
    })
    expect(place("LU", "2960317")?.aliases).toEqual(
      expect.arrayContaining(["Lëtzebuerg", "Luxemburg"]),
    )
    // Belgium's national table has no name column yet: GeoNames' names stay its official names.
    expect(manifest.countries.BE!.landArea.name).toBeUndefined()
    expect(place("BE", "90021009")).toMatchObject({ name_fr: "Ixelles", name_nl: "Elsene" })
  })

  it("drops an alias that holds an administrative word or is a description, and counts the drops", () => {
    for (const name of [
      "Wilz, chef-lieu de canton.",
      "Katwijk, zh",
      "Wormeldange, sur la Moselle.",
      "Gemeng Keel",
      "Bourglinster.",
    ])
      expect(aliasRejection(name), name).not.toBeNull()
    for (const name of [
      "Nuenen, Gerwen en Nederwetten",
      "'s-Gravenhage",
      "Den Bosch",
      "Esch-sur-Alzette",
    ])
      expect(aliasRejection(name), name).toBeNull()
    const lu = plan("LU")
    expect(lu.aliasesDropped).toEqual([
      {
        ref: "2960317",
        name: "Luxembourg, chef-lieu de canton.",
        reason: "a description, not a name",
      },
      { ref: "2960317", name: "Gemeng Lëtzebuerg", reason: "holds an administrative word" },
    ])
    expect(lu.adminWords).toEqual([])
  })

  it("takes a town's English name only when GeoNames prefers it, never a historic, short, affixed or plain one", () => {
    const kelmis = (rows: string[]) =>
      planWith("BE", { "geonames/alternatenames/BE.txt": rows }).places.find(
        (p) => p.source_ref === "90063040",
      )?.name_en
    const rejected = [
      alternate("88000011", "90063140", "en", "Calamine", "h"),
      alternate("88000012", "90063140", "en", "Kel", "s"),
      alternate("88000013", "90063140", "en", "Kelmis Municipality"),
    ]
    expect(kelmis(rejected)).toBe("Kelmis") // none usable: the local official name
    // A plain English name GeoNames does not prefer is not taken either (decision of 2026-11-30).
    expect(
      kelmis([...rejected, alternate("88000014", "90063140", "en", "Kelmis-La Calamine")]),
    ).toBe("Kelmis")
    expect(
      kelmis([
        ...rejected,
        alternate("88000014", "90063140", "en", "Kelmis-La Calamine"),
        alternate("88000015", "90063140", "en", "Neutral Moresnet", "p"),
      ]),
    ).toBe("Neutral Moresnet")
  })

  it("records the owner's decision on an English name in the manifest, and keeps listing it", () => {
    const config = structuredClone(manifest.countries.NL!)
    config.nameEn = { "90000518": "The Hague" }
    const nl = planCountry("NL", config, read, RULES.NL!, new Map(), land("NL"))
    expect(nl.places.find((p) => p.source_ref === "90000518")?.name_en).toBe("The Hague")
    expect(nl.exonyms).toEqual([
      {
        ref: "90000518",
        name_en: "The Hague",
        local: "'s-Gravenhage",
        geonames: null,
        by: "manifest",
      },
    ])
    expect(nl.englishCandidates).toEqual([]) // decided
  })

  it("drops an alias only for a current town elsewhere (PPL, PPLA–PPLA5, PPLC, PPLG), never a former or a section", () => {
    const town = (
      id: string,
      name: string,
      featureCode: string,
      a2: string,
      a3: string,
      a4: string,
    ) =>
      geoname({
        0: id,
        1: name,
        2: name,
        4: "51",
        5: "4",
        6: "P",
        7: featureCode,
        8: "BE",
        10: "VLG",
        11: a2,
        12: a3,
        13: a4,
      })
    const be = planWith("BE", {
      "geonames/BE.txt": [
        town("88000021", "Malines", "PPLX", "VOV", "44", "44021"), // a section of Ghent
        town("88000022", "Bergen", "PPLH", "VAN", "12", "12025"), // a former place in Mechelen
        town("88000023", "Mecheln", "PPL", "VOV", "44", "44021"), // a current village in Ghent
      ],
    })
    expect(be.places.find((p) => p.source_ref === "90012025")?.aliases).toEqual(["Malines"])
    expect(be.places.find((p) => p.source_ref === "90053053")?.aliases).toEqual(["Bergen"])
    expect(be.aliasesMisleading).toEqual([
      { ref: "90012025", name: "Mecheln", elsewhere: "VLG.VOV.44.44021" },
    ])
  })

  it("finds the town of the municipality's name by its main name before any alternate, never by a historic one", () => {
    // Reviewer's case: a larger town whose historic Dutch name is the municipality's must not take its place.
    const row = (cols: Record<number, string>) =>
      geoname({ 8: "NL", 10: "11", 11: "0999", ...cols })
    const nl = planWith(
      "NL",
      {
        "geonames/NL.txt": [
          row({
            0: "88000041",
            1: "Gemeente Tapstad",
            2: "Gemeente Tapstad",
            4: "52",
            5: "4.3",
            6: "A",
            7: "ADM2",
          }),
          row({
            0: "88000042",
            1: "Tapstad",
            2: "Tapstad",
            4: "52.1",
            5: "4.4",
            6: "P",
            7: "PPL",
            14: "500",
          }),
          row({
            0: "88000043",
            1: "Groot Dorp",
            2: "Groot Dorp",
            4: "52.2",
            5: "4.5",
            6: "P",
            7: "PPL",
            14: "90000",
          }),
        ],
        "geonames/alternatenames/NL.txt": [
          alternate("88000051", "88000043", "nl", "Tapstad", "h"),
          alternate("88000052", "88000043", "en", "Big Village", "p"),
        ],
      },
      [{ WijkenEnBuurten: "GM0999", OppervlakteLand_116: "1000" }],
    )
    expect(nl.places.find((p) => p.source_ref === "88000041")).toMatchObject({
      name_en: "Tapstad",
      lat: 52.1,
      lng: 4.4,
      point: "seat",
    })
    // A colloquial alternate does not make a namesake either: without the main-name town, the seat codes decide.
    const colloquial = planWith(
      "NL",
      {
        "geonames/NL.txt": [
          row({
            0: "88000041",
            1: "Gemeente Tapstad",
            2: "Gemeente Tapstad",
            4: "52",
            5: "4.3",
            6: "A",
            7: "ADM2",
          }),
          row({
            0: "88000043",
            1: "Groot Dorp",
            2: "Groot Dorp",
            4: "52.2",
            5: "4.5",
            6: "P",
            7: "PPL",
            14: "90000",
          }),
        ],
        "geonames/alternatenames/NL.txt": [
          alternate("88000051", "88000043", "nl", "Tapstad", "c"),
          alternate("88000052", "88000043", "en", "Big Village", "p"),
        ],
      },
      [{ WijkenEnBuurten: "GM0999", OppervlakteLand_116: "1000" }],
    )
    expect(colloquial.places.find((p) => p.source_ref === "88000041")).toMatchObject({
      name_en: "Tapstad",
      point: "municipality",
    })
  })

  it("ranks a seat of government (PPLG) above a provincial seat when no town bears the municipality's name", () => {
    const row = (cols: Record<number, string>) =>
      geoname({ 8: "NL", 10: "11", 11: "0999", 14: "1000", ...cols })
    const nl = planWith(
      "NL",
      {
        "geonames/NL.txt": [
          row({
            0: "88000031",
            1: "Gemeente Tapstad",
            2: "Gemeente Tapstad",
            4: "52",
            5: "4.3",
            6: "A",
            7: "ADM2",
          }),
          row({
            0: "88000032",
            1: "Provinciehuis",
            2: "Provinciehuis",
            4: "52.1",
            5: "4.4",
            6: "P",
            7: "PPLA",
          }),
          row({
            0: "88000033",
            1: "Regeringsdorp",
            2: "Regeringsdorp",
            4: "52.2",
            5: "4.5",
            6: "P",
            7: "PPLG",
          }),
          row({
            0: "88000034",
            1: "Groot Dorp",
            2: "Groot Dorp",
            4: "52.3",
            5: "4.6",
            6: "P",
            7: "PPL",
            14: "90000",
          }),
        ],
      },
      [{ WijkenEnBuurten: "GM0999", OppervlakteLand_116: "1000" }],
    )
    expect(nl.places.find((p) => p.source_ref === "88000031")).toMatchObject({
      lat: 52.2,
      lng: 4.5,
      point: "seat",
    })
  })

  it("flags a name that still holds an administrative word, so a new country's report shows it", () => {
    const row = [
      "99000001",
      "Communes réunies de Tapville",
      "Communes reunies de Tapville",
      "",
      "50.5",
      "4.5",
      "A",
      "ADM4",
      "BE",
      "",
      "WAL",
      "WNA",
      "92",
      "92999",
      "0",
      "",
      "",
      "",
      "",
    ].join("\t")
    const config = manifest.countries.BE!
    const be = planCountry(
      "BE",
      config,
      (path) => (path === config.places ? `${read(path)}${row}\n` : read(path)),
      RULES.BE!,
      new Map(),
      [...land("BE"), { CD_REFNIS: "92999", MS_AREA_KM2: "10" }],
    )
    expect(be.adminWords).toEqual([{ ref: "99000001", name: "Communes réunies de Tapville" }])
    expect(plan("BE").adminWords).toEqual([])
    expect(plan("NL").adminWords).toEqual([])
  })

  it("joins a postal row with a stale code by its place name to exactly one current town, else lists it", () => {
    // Hoevelaken (no admin2, as GeoNames' rows of merged municipalities have) is a village of Nijkerk: joined.
    const nl = plan("NL")
    expect(place("NL", "2750064")?.postal_codes).toContain("3871")
    expect(nl.postalMatchedByName).toBe(1)
    // "Bergen" is two current towns (North Holland, Limburg): never a guess, so listed.
    expect(nl.postalUnmatchedBy).toContainEqual({
      value: "(empty)",
      rows: 1,
      examples: ["1860 Bergen [admin1 07, admin2 -, admin3 -]"],
    })
  })

  it("lists unmatched postal rows by the joined column's value, with examples", () => {
    // Each example shows the row's admin codes and place, so the report says why it found no municipality.
    expect(plan("NL").postalUnmatchedBy).toContainEqual({
      value: "0599",
      rows: 1,
      examples: ["3011 Rotterdam [admin1 11, admin2 0599, admin3 -]"],
    })
    expect(plan("BE").postalUnmatchedBy).toEqual([
      {
        value: "21004",
        rows: 1,
        examples: ["1000 Bruxelles [admin1 BRU, admin2 BRU, admin3 21004]"],
      },
    ])
    expect(plan("BE").postalUnmatchedHidden).toBe(0)
    // Seventeen more groups: fifteen listed, and the report says how many more.
    const rows = Array.from({ length: 17 }, (_, i) =>
      [
        "BE",
        String(5000 + i),
        `Tap ${i}`,
        "",
        "WAL",
        "",
        "WNA",
        "",
        String(93000 + i),
        "50",
        "4",
        "4",
      ].join("\t"),
    )
    const many = planWith("BE", { "geonames/zip/BE.txt": rows })
    expect(many.postalUnmatchedBy).toHaveLength(15)
    expect(many.postalUnmatchedHidden).toBe(3) // 18 groups (21004 too), 15 listed
  })

  it("takes the Netherlands' polygon from its European map unit, not the feature with its Caribbean islands", () => {
    expect(plan("NL").boundary?.bbox).toEqual([3.37, 50.75, 7.2, 53.45])
  })

  it("stores Luxembourg's postal codes without the L- prefix and refuses one that fits no rule", () => {
    expect(place("LU", "2960317")?.postal_codes).toEqual(["1009", "1010"])
    expect(place("LU", "90000211")?.postal_codes).toEqual(["4001", "4002"])
    expect(plan("LU").postalRefused).toEqual([{ code: "L-999", reason: "does not fit LU's rule" }])
  })

  it("leaves out an alias, or a place, whose name is a taxonomy term (FR-037), and reports it", () => {
    const be = plan(
      "BE",
      new Map([
        ["malines", "tap_alias_term"],
        ["mons", "tap_name_term"],
      ]),
    )
    expect(be.aliasCollisions).toEqual([
      { ref: "90012025", name: "Malines", term: "tap_alias_term" },
    ])
    expect(be.places.find((p) => p.source_ref === "90012025")?.aliases).toEqual(["Mecheln"])
    expect(be.leftOut).toContainEqual({
      ref: "90053053",
      name: "Mons",
      reason: '"Mons" is also the taxonomy term "tap_name_term"',
    })
  })

  it("loads the ASCII name and English name as aliases where folding keeps letters apart (Lodz, Thessaloniki)", () => {
    // In-memory rows in GeoNames' format, for scripts the fixture countries do not use.
    const row = (
      id: string,
      name: string,
      ascii: string,
      fclass: string,
      fcode: string,
      cc: string,
      a1: string,
    ) =>
      [
        id,
        name,
        ascii,
        "",
        "51.77",
        "19.45",
        fclass,
        fcode,
        cc,
        "",
        a1,
        `${id}0`,
        "",
        "",
        "1",
        "",
        "",
        "",
        "",
      ].join("\t")
    const files: Record<string, string> = {
      places: [
        row("3093132", "Łódź", "Lodz", "A", "ADM2", "PL", "74"),
        row("734077", "Θεσσαλονίκη", "Thessaloniki", "A", "ADM2", "GR", "ESYE13"),
      ].join("\n"),
      alternates: "1\t734077\ten\tThessaloniki\t1\t\t\t\t\t\n",
      admin1: "",
      boundary: JSON.stringify({
        features: [{ properties: { ID: "X" }, geometry: { coordinates: [[[0, 0]]] } }],
      }),
    }
    const config = (lang: string) => ({
      level: "ADM2" as const,
      places: "places",
      alternateNames: "alternates",
      admin1: "admin1",
      languages: { default: [lang] },
      boundary: { file: "boundary", field: "ID", value: "X" },
      landArea: {
        file: "land",
        format: "csv" as const,
        code: "code",
        area: "area",
        unit: "km2" as const,
      },
    })
    const rule = { ...RULES.BE!, postal_pattern: "^[0-9]{5}$" }
    const land = [
      { code: "30931320", area: "293" },
      { code: "7340770", area: "19" },
    ]
    const pl = planCountry(
      "PL",
      config("pl"),
      (p) => files[p]!,
      { ...rule, code: "PL" },
      new Map(),
      land,
    )
    expect(pl.places[0]).toMatchObject({
      name_en: "Łódź",
      official_names: { pl: "Łódź" },
      aliases: ["Lodz"],
    })
    const gr = planCountry(
      "GR",
      config("el"),
      (p) => files[p]!,
      { ...rule, code: "GR" },
      new Map(),
      land,
    )
    // Never a non-Latin English name: without a town's English name, GeoNames' ASCII name, listed for review.
    expect(gr.places[0]).toMatchObject({
      name_en: "Thessaloniki",
      official_names: { el: "Θεσσαλονίκη" },
      aliases: [],
    })
    expect(gr.exonyms).toEqual([
      { ref: "734077", name_en: "Thessaloniki", local: "Θεσσαλονίκη", geonames: null, by: "ascii" },
    ])
  })

  it("leaves out a place whose point is no coordinate, which PostGIS would silently wrap", () => {
    const config = manifest.countries.NL!
    const nl = planCountry(
      "NL",
      config,
      (path) =>
        path === config.places
          ? read(path).replace("\t52.09083\t5.12222\t", "\t95\t5.12222\t")
          : read(path),
      RULES.NL!,
      new Map(),
      land("NL"),
    )
    expect(nl.leftOut).toEqual([
      {
        ref: "90000344",
        name: "Utrecht",
        reason: "reference point (95, 5.12222) is not a coordinate",
      },
    ])
  })

  it("finds labels several places of a country share (ticket 03's limit), as search folds them", () => {
    expect(
      sharedLabels([
        { place: "ghent", name: "Ghent", region: "Flemish Region" },
        { place: "ghent-flemish-region-be", name: "Ghent", region: "Flemish Region" },
        { place: "bergen", name: "Bergen", region: "North Holland" },
        { place: "bergen-limburg-nl", name: "Bergen", region: "Limburg" },
        { place: "liege", name: "Liège", region: "Walloon Region" },
        { place: "liege-2", name: "Liege", region: "Walloon Region" },
      ]),
    ).toEqual([
      { label: "Ghent, Flemish Region", places: ["ghent", "ghent-flemish-region-be"] },
      { label: "Liège, Walloon Region", places: ["liege", "liege-2"] },
    ])
  })

  it("names the candidate map units when the configured one is missing (the next report says which code)", () => {
    const config = structuredClone(manifest.countries.NL!)
    config.boundary.value = "NLZ"
    expect(planCountry("NL", config, read, RULES.NL!, new Map(), land("NL")).problems).toEqual([
      "0 Natural Earth features have GU_A3 = NLZ; exactly one is needed. Candidates in " +
        'naturalearth/ne_10m_admin_0_map_units.geojson: "Netherlands" (TYPE -, ADM0_A3 NLD, SOV_A3 -, GU_A3 NLX, ' +
        'SU_A3 -, BRK_A3 -, bbox 3.37,50.75,7.20,53.45); "Caribbean Netherlands" (TYPE -, ADM0_A3 NLD, SOV_A3 -, ' +
        "GU_A3 NLY, SU_A3 -, BRK_A3 -, bbox -68.42,12.03,-68.19,12.31)",
    ])
    config.boundary.value = "ZZZ"
    const atlantis = { ...RULES.NL!, code: "ZZ", name_en: "Atlantis" }
    expect(planCountry("ZZ", config, read, atlantis, new Map(), land("NL")).problems).toContain(
      "0 Natural Earth features have GU_A3 = ZZZ; exactly one is needed. No feature of " +
        "naturalearth/ne_10m_admin_0_map_units.geojson names ZZ, ZZZ or Atlantis",
    )
  })

  it("refuses an English-name decision for no municipality of the extract", () => {
    const config = structuredClone(manifest.countries.NL!)
    config.nameEn = { "123456": "Nowhere" }
    expect(planCountry("NL", config, read, RULES.NL!, new Map(), land("NL")).problems).toContain(
      "the manifest's nameEn names 123456, which is no municipality of geonames/NL.txt",
    )
  })

  it("refuses a country without exactly one polygon, or with a land-area table it cannot read", () => {
    const config = structuredClone(manifest.countries.BE!)
    config.boundary.value = "XXX"
    expect(planCountry("BE", config, read, RULES.BE!, new Map(), land("BE")).problems).toEqual([
      "0 Natural Earth features have ADM0_A3 = XXX; exactly one is needed. Candidates in " +
        'naturalearth/ne_10m_admin_0_countries.geojson: "Belgium" (TYPE -, ADM0_A3 BEL, SOV_A3 -, GU_A3 -, SU_A3 -, ' +
        "BRK_A3 -, bbox 2.52,49.50,6.37,51.50)",
    ])
    expect(
      planCountry("BE", manifest.countries.BE!, read, RULES.BE!, new Map(), [
        { REFNIS: "44021", AREA: "1" },
      ]).problems,
    ).toEqual([
      'the land-area file has no column "CD_REFNIS" or "MS_AREA_KM2"; its columns: REFNIS, AREA',
    ])
    expect(
      planCountry("BE", manifest.countries.BE!, read, RULES.BE!, new Map(), [
        ...land("BE"),
        { CD_REFNIS: "44021", MS_AREA_KM2: "1" },
      ]).problems,
    ).toEqual(["the land-area file lists 1 code(s) more than once (44021)"])
  })
})

describe("the production manifest", () => {
  const production = JSON.parse(readFileSync("scripts/gazetteer/sources.json", "utf8")) as Manifest
  it("passes the licence check and pins Natural Earth by its git blob at tag v5.1.2", () => {
    expect(sourceProblems(production)).toEqual([])
    expect(production.fixture).toBe(false)
    expect(production.sources.naturalEarth!.files.map((f) => f.checksum)).toEqual([
      "git-blob-sha1:5ebc66e25fc1af01edaebe9375c546655e04cf1e",
      "git-blob-sha1:003025bf947f0c083318dfdb86a69b8dd0678947",
    ])
  })
  it("uses the country rules the fixture tests (only the land-area files differ)", () => {
    // The land-area files differ, and the fixture's decision about the seed's `ghent` (existingPlaces).
    const rules = (m: Manifest, code: string) =>
      Object.fromEntries(
        Object.entries(m.countries[code]!).filter(
          ([key]) => key !== "landArea" && key !== "existingPlaces",
        ),
      )
    for (const code of ["BE", "NL", "LU"])
      expect(rules(production, code), code).toEqual(rules(manifest, code))
  })
})
