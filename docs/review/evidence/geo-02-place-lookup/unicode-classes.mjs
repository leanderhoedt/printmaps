// Geo-expansion ticket 02: the two bracket expressions of migration 0050's place_key, from this Node's Unicode tables:
// JavaScript's \p{M} (removed after NFD) and [\p{L}\p{N}] (kept; anything else becomes a space). Run with Node 26
// (Unicode 17): `node docs/review/evidence/geo-02-place-lookup/unicode-classes.mjs`. A newer Unicode in Node or in
// Postgres needs a new migration only if tests/integration/place-lookup.test.ts (every assigned code point) fails.
const ranges = (re) => {
  const out = []
  let start = -1
  for (let c = 0; c <= 0x110000; c++) {
    const ok = c < 0x110000 && !(c >= 0xd800 && c <= 0xdfff) && re.test(String.fromCodePoint(c))
    if (ok && start < 0) start = c
    if (!ok && start >= 0) {
      out.push([start, c - 1])
      start = -1
    }
  }
  return out
}
const hex = (c) =>
  c <= 0xffff ? "\\u" + c.toString(16).padStart(4, "0") : "\\U" + c.toString(16).padStart(8, "0")
const ascii = (c) => (c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a)
const one = (c) => (ascii(c) ? String.fromCharCode(c) : hex(c))
const bracket = (rs) => rs.map(([a, b]) => (a === b ? one(a) : `${one(a)}-${one(b)}`)).join("")
console.log(`Unicode ${process.versions.unicode}`)
console.log(`marks:   [${bracket(ranges(/^\p{M}$/u))}]`)
console.log(`letters: [^${bracket(ranges(/^[\p{L}\p{N}]$/u))}]+`)
