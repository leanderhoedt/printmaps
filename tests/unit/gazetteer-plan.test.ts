import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import {
  assignSlugs,
  checksumState,
  landAreaRows,
  planCountry,
  sharedLabels,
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
          source_ref: "3",
          name_en: "Θήβα",
          ascii: "Thiva",
          region: null,
          population: null,
          country: "GR",
        },
      ],
      new Set(["ghent", "bergen-limburg-nl"]),
    )
    expect(Object.fromEntries(slugs)).toEqual({ "1": "bergen", "2": "bergen-2", "3": "thiva" })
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
    expect(place("BE", "90063023")).toMatchObject({ name_de: "Eupen", name_fr: null, aliases: [] })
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
    expect(be.postalUnmatched).toBe(1) // 1000, Brussels' code: not in the extract, and never joined by its name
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
    // The municipality's own official name, not its town's: "Bergen (NH.)", as CBS names it.
    expect(place("NL", "90000373")).toMatchObject({
      name_en: "Bergen (NH.)",
      name_nl: "Bergen (NH.)",
      region: "North Holland",
    })
    expect(place("NL", "90000893")).toMatchObject({
      name_en: "Bergen (L)",
      name_nl: "Bergen (L)",
      region: "Limburg",
    })
    expect(place("NL", "90001900")).toMatchObject({
      name_en: "Súdwest-Fryslân",
      official_names: { fy: "Súdwest-Fryslân" },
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
        "Stad Lëtzebuerg",
        "Stadt Luxemburg",
      ].map(stripAffixes),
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
      "Lëtzebuerg",
      "Luxemburg",
    ])
    for (const name of [
      "Stad aan 't Haringvliet",
      "Stadtbredimus",
      "Gemeentehuis",
      "Canton",
      "Ixelles - Elsene",
    ])
      expect(stripAffixes(name)).toBe(name)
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
    // "Canton de Clervaux" is the commune Clervaux; its Luxembourgish "Gemeng Klierf" is an official name.
    expect(place("LU", "90000501")).toMatchObject({
      name_en: "Clervaux",
      name_fr: "Clervaux",
      name_de: "Clervaux",
      official_names: { lb: "Klierf" },
    })
  })

  it("takes an exonym only from the town of the municipality's name, found by an alternate name too, and lists it", () => {
    // The Hague's town is "The Hague" in GeoNames with "Den Haag" as its Dutch name; a decoy seat code elsewhere loses.
    expect(place("NL", "90000518")).toMatchObject({
      name_en: "The Hague",
      name_nl: "Den Haag",
      aliases: ["La Haye"], // not the historic "'s-Gravenhage" (isHistoric)
      lng: 4.29861,
      point: "seat",
    })
    expect(plan("NL").exonyms).toEqual([
      { ref: "90000518", name_en: "The Hague", local: "Den Haag" },
    ])
    expect(plan("BE").exonyms).toEqual([{ ref: "2797657", name_en: "Ghent", local: "Gent" }])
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

  it("lists unmatched postal rows by the joined column's value, with examples", () => {
    expect(plan("NL").postalUnmatchedBy).toEqual([
      { value: "0599", rows: 1, examples: ["3011 Rotterdam"] },
    ])
    expect(plan("BE").postalUnmatchedBy).toEqual([
      { value: "21004", rows: 1, examples: ["1000 Bruxelles"] },
    ])
  })

  it("takes the Netherlands' polygon from its European map unit, not the feature with its Caribbean islands", () => {
    expect(plan("NL").boundary?.bbox).toEqual([3.37, 50.75, 7.2, 53.45])
  })

  it("stores Luxembourg's postal codes without the L- prefix and refuses one that fits no rule", () => {
    expect(place("LU", "2960317")).toMatchObject({
      name_en: "Luxembourg",
      name_fr: "Luxembourg",
      name_de: "Luxemburg",
      official_names: { lb: "Lëtzebuerg" },
      municipality: "Luxembourg / Luxemburg / Lëtzebuerg",
      postal_codes: ["1009", "1010"],
    })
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
    // A municipality-level English name is never the place's name (its town's preferred one would be): the ASCII
    // name is the alias that makes "Thessaloniki" find it.
    expect(gr.places[0]).toMatchObject({
      name_en: "Θεσσαλονίκη",
      official_names: { el: "Θεσσαλονίκη" },
      aliases: ["Thessaloniki"],
    })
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
