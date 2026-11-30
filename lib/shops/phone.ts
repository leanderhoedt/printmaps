import "server-only"

import { isSupportedCountry, parsePhoneNumberFromString } from "libphonenumber-js/max"

// Geo-expansion ticket 06 (ADR-0012 §7, D-084 §7): the one place a phone number is read. A number an owner proposes or
// an import carries is read with its listing's country as the default region (a valid international number is
// accepted as such), stored in E.164 and shown in international format. A valid number is never proof that it is the
// shop's: D-042's permission rules decide what is public. libphonenumber-js's full (`max`) metadata, so a number is
// valid only in an allocated range of its country (`min` checks the length alone and takes 09 123 45 67 or
// 0400 00 00 00); its size does not matter, as it is server-only: no client bundle carries the library
// (tests/e2e/shop-profile.spec.ts scans for it). Erasure compares numbers in the database, without this module
// (migrations 0053, 0054: phone_words).

const read = (text: string, country: string | null) => {
  const number = parsePhoneNumberFromString(text.trim(), {
    defaultCountry: country && isSupportedCountry(country) ? country : undefined,
    extract: false, // the whole text is the number: "tel: 09 …" or "call 09 …" is refused
  })
  // E.164 has no extension: a number with one is refused rather than cut off.
  return number?.isValid() && !number.ext ? number : null
}

/** A number as written, read in `country` (its ISO code; null: international only): E.164, or null if not valid. */
export const toE164 = (text: string, country: string | null) => read(text, country)?.number ?? null

/**
 * A stored number as the profile shows it: its international format, linked to E.164. Null for a stored value that is
 * not a valid number (shown as written); one stored before E.164 reads in the listing's country.
 */
export function phoneDisplay(stored: string, country: string | null) {
  const number = read(stored, country)
  return number ? { text: number.formatInternational(), href: number.getURI() } : null
}

/** A stored number as text: its international format, or as stored when it is not a valid number there. */
export const phoneText = (stored: string, country: string | null) =>
  phoneDisplay(stored, country)?.text ?? stored
