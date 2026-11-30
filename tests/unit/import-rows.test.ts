import { describe, expect, it } from "vitest"

import { MAX_BYTES } from "../../lib/imports/fields"
import {
  autoMapping,
  latestToday,
  parseCsv,
  readFile,
  readRows,
  readSource,
} from "../../lib/imports/rows"
import { fixturePlaces } from "../support/places"

// Ticket 52 (FR-036, FR-054.3): reading a CSV file for the dry run, before the database's checks (integration:
// tests/integration/import-preview.test.ts).
const PLACES = fixturePlaces([
  {
    slug: "ghent",
    name_en: "Ghent",
    name_nl: "Gent",
    name_fr: null,
    name_de: null,
    aliases: ["Gand"],
    postal_codes: ["9000"],
    region: "Flemish Region",
  },
  {
    slug: "genk",
    name_en: "Genk",
    name_nl: "Genk",
    name_fr: null,
    name_de: null,
    aliases: [],
    postal_codes: ["3600"],
    region: "Flemish Region",
  },
])
const TERMS = new Map([
  ["digital", "Digital"],
  ["foil", "Foil"],
])
const rows = (text: string) => {
  const records = parseCsv(text)!
  return readRows(records, autoMapping(records[0]!), PLACES, TERMS)
}
const codes = (text: string) => rows(text).map((r) => r.problems.map((p) => p.code))

describe("parseCsv", () => {
  it("reads quoted cells, doubled quotes, CRLF and a BOM, and skips blank lines", () => {
    expect(parseCsv('﻿name,description\r\n"A, B","say ""hi""\nthere"\r\n\r\nC,\n')).toEqual([
      ["name", "description"],
      ["A, B", 'say "hi"\nthere'],
      ["C", ""],
    ])
  })
  it("takes semicolons when the header has more of them (Excel where the decimal sign is a comma)", () => {
    expect(parseCsv("name;lat\nA;51,05\n")).toEqual([
      ["name", "lat"],
      ["A", "51,05"],
    ])
  })
  it("refuses a quote that is never closed", () => {
    expect(parseCsv('name\n"open')).toBeNull()
  })
})

describe("readFile", () => {
  it("names why a file cannot be read", () => {
    const enc = (t: string) => new TextEncoder().encode(t)
    expect(readFile(new Uint8Array())).toEqual({ problem: "missing" })
    expect(readFile(new Uint8Array(MAX_BYTES + 1).fill(65))).toEqual({ problem: "size" })
    expect(readFile(new Uint8Array([0x6e, 0xff, 0x0a]))).toEqual({ problem: "encoding" })
    expect(readFile(enc("name\n"))).toEqual({ problem: "empty" })
    for (const blank of ["\n", ",,,\n", "\uFEFF\n"])
      expect(readFile(enc(blank))).toEqual({ problem: "empty" })
    expect(readFile(enc(`name\n${"A\n".repeat(5001)}`))).toEqual({ problem: "rows" })
    expect(
      readFile(enc(`${Array.from({ length: 51 }, (_, i) => `c${i}`).join(",")}\nA\n`)),
    ).toEqual({ problem: "wide" })
  })
})

describe("autoMapping", () => {
  it("reads English, Dutch and French header names, each column once", () => {
    expect(
      autoMapping([
        "Naam",
        "Gemeente",
        "Code postal",
        "Site web",
        "E-mail",
        "Téléphone",
        "Lat",
        "Longitude",
      ]),
    ).toMatchObject({
      name: 0,
      place: 1,
      postal_code: 2,
      website: 3,
      email: 4,
      phone: 5,
      lat: 6,
      lng: 7,
    })
    expect(autoMapping(["name", "name"])).toMatchObject({ name: 0, place: null })
  })
})

describe("readRows", () => {
  const head = "name,place,website,phone,lat,lng,capabilities,description\n"
  it("a place by name, alias or postal code; a name that fits several, or none, is a problem", () => {
    const read = rows(
      `${head}Shop A,Gand,,,,,,\nShop B,9000,,,,,,\nShop C,Ge,,,,,,\nShop D,Paris,,,,,,\n`,
    )
    expect(read.map((r) => r.place)).toEqual(["ghent", "ghent", null, null])
    expect(read[2]!.problems).toEqual([
      {
        field: "place",
        code: "place_ambiguous",
        params: {
          value: "Ge",
          places: "Genk, Flemish Region, Belgium; Ghent, Flemish Region, Belgium",
        },
      },
    ])
    expect(read[3]!.problems[0]!.code).toBe("place_unknown")
  })
  // Geo-expansion ticket 06 (ADR-0012 §7): a number is read in its place's country; an international one anywhere.
  it("reads a phone number in its place's country, and names the country when it is not valid there", () => {
    const places = fixturePlaces([
      ...["ghent", "new-york", "rome"].map((slug, i) => ({
        slug,
        name_en: slug,
        name_nl: null,
        name_fr: null,
        name_de: null,
        aliases: [],
        postal_codes: [],
        country: ["BE", "US", "IT"][i],
      })),
    ])
    const records = parseCsv(
      "name,place,phone\nShop A,ghent,09 223 45 67\nShop B,new-york,(212) 555-0100\nShop C,rome,06 1234 5678\n" +
        "Shop D,ghent,+44 20 7946 0000\nShop E,new-york,09 223 45 67\nShop F,ghent,12345\n",
    )!
    const read = readRows(records, autoMapping(records[0]!), places, TERMS)
    expect(read.slice(0, 4).map((r) => r.problems)).toEqual([[], [], [], []])
    expect(read.slice(4).map((r) => r.problems)).toEqual([
      [
        {
          field: "phone",
          code: "phone",
          params: { value: "09 223 45 67", country: "United States" },
        },
      ],
      [{ field: "phone", code: "phone", params: { value: "12345", country: "Belgium" } }],
    ])
  })
  it("a formula cell is refused and kept as text; a phone or a negative coordinate is not a formula", () => {
    const read = rows(
      `${head}=1+1,Ghent,,,,,,\nShop A,Ghent,,+32 9 000 00 00,51.05,-3.7,,\nShop B,Ghent,,,,,,-cmd|calc\nShop C,Ghent,,,,,,@SUM(A1)\n`,
    )
    expect(read[0]!.problems).toEqual([{ field: "name", code: "formula", params: { sign: "=" } }])
    expect(read[0]!.values.name).toBe("=1+1")
    expect(read[1]!.problems).toEqual([])
    expect(read[1]!.point).toEqual([-3.7, 51.05])
    expect(read.slice(2).map((r) => r.problems.map((p) => p.code))).toEqual([
      ["formula"],
      ["formula"],
    ])
    // A sign before a digit is still a formula in text (`-2+3+cmd|…`, `+1+HYPERLINK(…)`).
    expect(
      codes(
        `${head}Shop E,Ghent,,,,,,-2+3+cmd|' /C calc'!A0\n"+1+HYPERLINK(""https://x"",""y"")",Ghent,,,,,,\n`,
      ),
    ).toEqual([["formula"], ["formula"]])
  })
  it("a point needs both coordinates, as numbers in range; a decimal comma is read", () => {
    expect(
      codes(
        `${head}Shop A,Ghent,,,51.05,,,\nShop B,Ghent,,,north,3.7,,\nShop C,Ghent,,,51.05,190,,\n`,
      ),
    ).toEqual([["point_half"], ["point_number"], ["point_number"]])
    expect(rows(`${head}Shop A,Ghent,,,"51,05","3,7",,\n`)[0]!.point).toEqual([3.7, 51.05])
  })
  it("capabilities are term:provision, active terms only, each once", () => {
    const read = rows(
      `${head}Shop A,Ghent,,,,,"digital:in_house; foil:outsourced",\nShop B,Ghent,,,,,digital,\nShop C,Ghent,,,,,laser:in_house,\nShop D,Ghent,,,,,digital:maybe,\nShop E,Ghent,,,,,"digital:in_house;digital:unknown",\n`,
    )
    expect(read[0]!.capabilities).toEqual([
      { term: "digital", provision: "in_house" },
      { term: "foil", provision: "outsourced" },
    ])
    expect(read.slice(1).map((r) => r.problems.map((p) => p.code))).toEqual([
      ["capability_format"],
      ["capability_term"],
      ["capability_provision"],
      ["capability_repeated"],
    ])
  })
  it("a website must be a public http(s) address, and is kept as a browser follows it", () => {
    const read = rows(
      `${head}Shop A,Ghent,https://Example.be,,,,,\nShop B,Ghent,javascript:alert(1),,,,,\nShop C,Ghent,http://localhost,,,,,\n`,
    )
    expect(read[0]!.website).toBe("https://example.be/")
    expect(read.slice(1).map((r) => r.problems.map((p) => p.code))).toEqual([
      ["website"],
      ["website"],
    ])
  })
})

describe("readSource", () => {
  const source = {
    name: "Demo dataset",
    type: "other",
    url: "",
    licence: "CC BY 4.0",
    acquisition: "Licensed download",
    captured: "2026-11-01",
    attribution: "Demo dataset contributors",
    allowedUse: "The licence allows republishing with attribution.",
  }
  it("takes a complete source", () => {
    expect(readSource(source, "2026-11-10")).toEqual({
      source: { ...source, url: null },
      invalid: [],
    })
  })
  it("names each field that breaks its rule: OpenStreetMap, a day that does not exist, a later day, a private URL", () => {
    expect(readSource({ ...source, type: "osm" }, "2026-11-10").invalid).toEqual(["type"])
    expect(readSource({ ...source, captured: "2026-02-30" }, "2026-11-10").invalid).toEqual([
      "captured",
    ])
    expect(readSource({ ...source, captured: "2026-13-01" }, "2026-11-10").invalid).toEqual([
      "captured",
    ])
    expect(readSource({ ...source, captured: "2026-11-11" }, "2026-11-10").invalid).toEqual([
      "captured",
    ])
    expect(readSource({ ...source, url: "http://10.0.0.1/data" }, "2026-11-10").invalid).toEqual([
      "url",
    ])
    // The gazetteer loader's mark is reserved (geo-expansion ticket 04, migration 0052).
    expect(
      readSource({ ...source, acquisition: " Gazetteer Loader " }, "2026-11-10").invalid,
    ).toEqual(["acquisition"])
    expect(readSource({}, "2026-11-10").invalid).toEqual([
      "name",
      "type",
      "licence",
      "acquisition",
      "captured",
      "attribution",
      "allowedUse",
    ])
  })
})

// Geo-expansion ticket 08 (ADR-0012 §10): an optional `country` column, an ISO code or an English name.
describe("readRows with a country column", () => {
  const COUNTRIES = [
    { code: "BE", name: "Belgium" },
    { code: "NL", name: "Netherlands" },
  ]
  const places = fixturePlaces(
    (
      [
        ["mons", "BE", "Mons", ["Bergen"]],
        ["bergen-nh", "NL", "Bergen", []],
        ["rotterdam", "NL", "Rotterdam", []],
      ] as const
    ).map(([slug, country, name_en, aliases]) => ({
      slug,
      country,
      name_en,
      name_nl: null,
      name_fr: null,
      name_de: null,
      aliases: [...aliases],
      postal_codes: [],
    })),
  )
  const read = (text: string) => {
    const records = parseCsv(text)!
    return readRows(records, autoMapping(records[0]!), places, TERMS, COUNTRIES)
  }

  it("reads the column by its English, Dutch or French header", () => {
    for (const header of ["country", "Country code", "Land", "Pays"])
      expect(autoMapping(["name", "place", header]).country, header).toBe(2)
  })

  it("resolves a place within the row's country, and flags a shared name without one", () => {
    const rows = read(
      "name,place,country\nShop A,Bergen,NL\nShop B,Bergen,netherlands\nShop C,Bergen,BE\nShop D,Bergen,\n",
    )
    expect(rows.map((r) => [r.place, r.problems.map((p) => p.code)])).toEqual([
      ["bergen-nh", []],
      ["bergen-nh", []],
      ["mons", []],
      [null, ["place_ambiguous"]],
    ])
  })

  it("names an unknown country, and a place that is not in the named one", () => {
    const rows = read("name,place,country\nShop A,Bergen,Holland\nShop B,Rotterdam,BE\n")
    expect(rows.map((r) => r.problems)).toEqual([
      [{ field: "country", code: "country_unknown", params: { value: "Holland" } }],
      [
        {
          field: "place",
          code: "place_unknown_in",
          params: { value: "Rotterdam", country: "Belgium" },
        },
      ],
    ])
  })
})

// Geo-expansion ticket 08: "today" is not judged in Brussels alone (it is still yesterday there at 00:30 in Athens), but
// in the latest time of the rollout (ADR-0012 §1), UTC+3.
describe("the date data was obtained", () => {
  const source = (captured: string) => ({
    name: "Demo source",
    type: "other",
    licence: "Test fixtures",
    acquisition: "Written for the tests",
    captured,
    attribution: "Print Shop Atlas tests",
    allowedUse: "Labelled synthetic rows only.",
  })
  it.each([
    ["winter", "2026-12-14T22:30:00Z", "2026-12-15"],
    ["summer", "2026-07-14T21:30:00Z", "2026-07-15"],
  ])("accepts today at 00:30 in Athens (%s), and refuses a later day", (_, now, athensToday) => {
    const today = latestToday(new Date(now))
    expect(readSource(source(athensToday), today)).toMatchObject({ invalid: [] })
    const later = new Date(Date.parse(`${athensToday}T00:00:00Z`) + 2 * 86_400_000)
    expect(readSource(source(later.toISOString().slice(0, 10)), today)).toEqual({
      invalid: ["captured"],
    })
  })

  // The date becomes a public `confirmed_at`: at midday, tomorrow in Belgium is not accepted.
  it.each([
    ["winter", "2026-12-14T12:00:00Z", "2026-12-14", "2026-12-15"],
    ["summer", "2026-07-14T12:00:00Z", "2026-07-14", "2026-07-15"],
  ])(
    "refuses tomorrow's Belgian date at 12:00 UTC (%s)",
    (_, now, belgianToday, belgianTomorrow) => {
      const today = latestToday(new Date(now))
      expect(readSource(source(belgianToday), today)).toMatchObject({ invalid: [] })
      expect(readSource(source(belgianTomorrow), today)).toEqual({ invalid: ["captured"] })
    },
  )
})
