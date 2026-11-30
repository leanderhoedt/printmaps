import { describe, expect, it } from "vitest"

import { shopJsonLd } from "../../lib/shops/json-ld"

// Ticket 09 (FR-042): honest LocalBusiness JSON-LD from real fields only. Unknown fields are omitted, never guessed;
// no coordinates (a city-level listing must not reveal a point, and exact points are not part of the profile yet).
const base = {
  slug: "demo-print-house-01",
  name: "Demo Print House 01",
  place: "Ghent",
  postalCode: "9000",
  country: "BE",
  region: "Flemish Region", // a region BE's address line does not name, so no addressRegion (ticket 12)
  addressFormat: "{place}, {postal} · {country}",
  website: "https://demo-print-house-01.example",
  publicEmail: null,
  publicPhone: null,
  description: null,
}
const site = "https://atlas.example"

describe("shopJsonLd", () => {
  it("describes the business from its public fields, with the profile as its page", () => {
    expect(shopJsonLd(base, site)).toEqual({
      "@context": "https://schema.org",
      "@type": "LocalBusiness",
      "@id": "https://atlas.example/shops/demo-print-house-01#shop",
      name: "Demo Print House 01",
      mainEntityOfPage: "https://atlas.example/shops/demo-print-house-01",
      url: "https://demo-print-house-01.example/",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Ghent",
        postalCode: "9000",
        addressCountry: "BE",
      },
    })
  })

  it("adds contact details and a description only when they are public, and omits everything unknown", () => {
    const full = shopJsonLd(
      {
        ...base,
        publicEmail: "hello@demo.example",
        publicPhone: "+32 000 00 00 01",
        description: "Offset and digital.",
      },
      site,
    )
    expect(full).toMatchObject({
      email: "hello@demo.example",
      telephone: "+32 000 00 00 01",
      description: "Offset and digital.",
    })
    // Geo-expansion ticket 06: a valid number in its international format, a stored national one included.
    expect(shopJsonLd({ ...base, publicPhone: "09 223 45 67" }, site).telephone).toBe(
      "+32 9 223 45 67",
    )
    expect(
      shopJsonLd({ ...base, country: "US", publicPhone: "+12125550100" }, site).telephone,
    ).toBe("+1 212 555 0100")
    const bare = shopJsonLd({ ...base, website: "javascript:alert(1)", postalCode: null }, site)
    expect(bare).not.toHaveProperty("url")
    expect(bare.address).toEqual({
      "@type": "PostalAddress",
      addressLocality: "Ghent",
      addressCountry: "BE",
    })
    for (const key of ["geo", "aggregateRating", "review", "openingHours", "priceRange"])
      expect(bare).not.toHaveProperty(key)
  })
})

describe("jsonLdScript", () => {
  it("escapes < so a value cannot close the script element", async () => {
    const { jsonLdScript } = await import("../../lib/shops/json-ld")
    const text = jsonLdScript({ name: "</script><script>alert(1)</script>" })
    expect(text).not.toContain("<")
    expect(JSON.parse(text)).toEqual({ name: "</script><script>alert(1)</script>" })
  })
})
