import { describe, expect, it } from "vitest"

import { phoneDisplay, phoneText, toE164 } from "../../lib/shops/phone"

// Geo-expansion ticket 06 (ADR-0012 §7, D-084 §7): a number is read with the listing's country as the default region,
// stored in E.164 and shown in international format. The owner's regression list: BE, NL and LU as before; NANP;
// Italy's kept leading 0; UK national and international forms. Test fixtures, never a shop's: the UK and US numbers are
// Ofcom's drama range (020 7946 0xxx) and NANP's fictional 555-01xx; the others are numbers in allocated ranges.
describe("reading a phone number in its listing's country", () => {
  it.each([
    // Belgium, the Netherlands and Luxembourg: the forms the atlas already took.
    ["BE", "09 223 45 67", "+3292234567"],
    ["BE", "+32 9 223 45 67", "+3292234567"],
    ["BE", "+32 (0)9 223 45 67", "+3292234567"],
    ["BE", "0032 9 223 45 67", "+3292234567"],
    ["BE", "09/223.45.67", "+3292234567"],
    ["BE", "0471 12 34 56", "+32471123456"],
    ["NL", "010 123 4567", "+31101234567"],
    ["NL", "06-12345678", "+31612345678"],
    ["LU", "621 123 456", "+352621123456"],
    ["LU", "+352 26 12 34 56", "+35226123456"],
    // NANP.
    ["US", "(212) 555-0100", "+12125550100"],
    ["US", "212-555-0100", "+12125550100"],
    ["US", "+1 212 555 0100", "+12125550100"],
    ["US", "1 212 555 0100", "+12125550100"],
    // Italy keeps its leading 0.
    ["IT", "06 1234 5678", "+390612345678"],
    ["IT", "+39 06 1234 5678", "+390612345678"],
    // The UK, nationally and internationally.
    ["GB", "020 7946 0000", "+442079460000"],
    ["GB", "+44 20 7946 0000", "+442079460000"],
    ["GB", "+44 (0)20 7946 0000", "+442079460000"],
    // A valid international number is accepted as such, wherever the listing is.
    ["BE", "+44 20 7946 0000", "+442079460000"],
    ["US", "+32 9 223 45 67", "+3292234567"],
  ])("%s %s is %s", (country, written, e164) => {
    expect(toE164(written, country)).toBe(e164)
  })

  it.each([
    // Valid in form, but in no allocated range (the full metadata knows; the "min" set would accept each).
    ["BE", "09 123 45 67"],
    ["BE", "02 000 00 00"],
    ["BE", "0400 00 00 00"],
    ["BE", "0800 00 000"],
    ["NL", "06 00000000"],
    ["LU", "20 00 00"],
    ["BE", "12345"], // too short for Belgium
    ["BE", "+32 1234"],
    ["US", "(012) 555-0100"], // no NANP area code starts with 0
    ["US", "555-0100"], // no area code
    ["BE", "call us"],
    ["BE", "tel: 09 223 45 67"], // a number, and nothing else
    ["BE", "09 223 45 67 ext 3"], // E.164 has no extension: refused, never cut off
    ["XR", "09 223 45 67"], // no rules for the region: only an international number is read
  ])("%s %s is not a valid number there", (country, written) => {
    expect(toE164(written, country)).toBeNull()
  })

  it("reads an international number without a country", () => {
    expect(toE164("+32 9 223 45 67", null)).toBe("+3292234567")
    expect(toE164("09 223 45 67", null)).toBeNull()
  })
})

describe("showing a stored number", () => {
  it("shows the international format and links E.164", () => {
    expect(phoneDisplay("+3292234567", "BE")).toEqual({
      text: "+32 9 223 45 67",
      href: "tel:+3292234567",
    })
    // A value stored before E.164 reads the same way, with the listing's country.
    expect(phoneDisplay("09 223 45 67", "BE")).toEqual({
      text: "+32 9 223 45 67",
      href: "tel:+3292234567",
    })
    expect(phoneDisplay("+12125550100", "US")).toEqual({
      text: "+1 212 555 0100",
      href: "tel:+12125550100",
    })
    expect(phoneDisplay("+390612345678", "IT")?.text).toBe("+39 06 1234 5678")
  })

  it("leaves a stored value that is not a valid number to be shown as written", () => {
    expect(phoneDisplay("+32 000 00 00 01", "BE")).toBeNull()
    expect(phoneText("+32 000 00 00 01", "BE")).toBe("+32 000 00 00 01")
    // Staff pages read the stored E.164 without the listing's country.
    expect(phoneText("+12125550100", null)).toBe("+1 212 555 0100")
  })
})
