// Geo-expansion ticket 02 (ADR-0012 §5): how a place name reads as a search key, once for both sides. The unit test
// holds lib/places.ts `normalize` to it, the integration test holds the database's `place_key` (migration 0050) to it,
// so the two fold every name alike. Letters keep their script; only marks, case and punctuation go.
export const PLACE_KEYS: [name: string, key: string][] = [
  ["  Liège ", "liege"],
  ["Sint-Niklaas", "sint niklaas"],
  ["'s-Hertogenbosch", "s hertogenbosch"],
  ["Bruxelles", "bruxelles"],
  ["Lüttich", "luttich"],
  ["São Paulo", "sao paulo"],
  ["Zürich", "zurich"],
  ["Łódź", "łodz"], // Ł has no decomposition: it stays a letter of its own
  ["Ærøskøbing", "ærøskøbing"],
  ["Straße", "straße"],
  ["İstanbul", "istanbul"],
  ["Θεσσαλονίκη", "θεσσαλονικη"],
  ["ΣΑΜΟΣ", "σαμος"], // final sigma, as JavaScript lower-cases it
  ["Пловдив", "пловдив"],
  ["Йошкар-Ола", "иошкар ола"], // the breve is a mark
  ["Hà Nội", "ha noi"],
  ["3011 AB", "3011 ab"],
  ["L-1009", "l 1009"],
  ["Saint-Jean-sur-Richelieu (QC)", "saint jean sur richelieu qc"],
  ["—", ""],
  ["", ""],
]
