import { inflateSync } from "node:zlib"

/*
 * Ticket 98 (claim evidence; OWASP File Upload Cheat Sheet): a structural check of a PDF before it is scanned and kept,
 * as defence in depth. Nothing here renders or runs the file: it reads its bytes as text and inflates its object streams
 * (where PDF objects can hide), within fixed bounds and in linear time. A PDF passes only when it is a whole,
 * unencrypted PDF with no active content (JavaScript, launch, import or submit actions, remote go-to, embedded or
 * attached files, rich media, 3D, movies, sounds, XFA). What it cannot read with certainty is refused, not trusted: a
 * comment that mentions the file's structure, an object stream with a filter other than one Flate, or a predictor.
 * This is not a PDF parser: it does not prove a PDF harmless (the 2026-11-15 review found bypasses of an earlier
 * version), so PDFs stay off unless the owner enables them after a normaliser (ticket 100); a malware scan follows it.
 */

/** Names that make a PDF do something beyond showing pages (exact: PDF names are case-sensitive). */
const ACTIVE = new Set([
  "JavaScript",
  "JS",
  "Launch",
  "EmbeddedFile",
  "EmbeddedFiles",
  "EF",
  "FileAttachment",
  "AF",
  "RichMedia",
  "3D",
  "Rendition",
  "Movie",
  "Sound",
  "XFA",
  "SubmitForm",
  "ImportData",
  "GoToE",
  "GoToR",
])
const FLATE = new Set(["FlateDecode", "Fl"])
const MAX_STREAM = 20 * 1024 * 1024
const MAX_INFLATED = 50 * 1024 * 1024
const MAX_STREAMS = 20_000

export type PdfProblem = "pdf_active" | "pdf_encrypted" | "pdf_unreadable"

/**
 * Every PDF name in `text`, with `#xx` escapes decoded (`/J#61vaScript` is `/JavaScript`). A name ends at PDF white
 * space (NUL, tab, line feed, form feed, carriage return, space) or a delimiter.
 */
export function pdfNames(text: string): string[] {
  return [...text.matchAll(/\/([^\0\t\n\f\r /[\]()<>{}%]+)/g)].map((m) =>
    m[1]!.replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))),
  )
}

const hasActive = (text: string) => pdfNames(text).some((name) => ACTIVE.has(name))

/** Each stream: where its data starts and ends, and its dictionary's text (bounded), found in one pass. */
function streams(text: string) {
  const found: { dict: string; start: number; end: number }[] = []
  let at = 0
  for (;;) {
    const keyword = text.indexOf("stream", at)
    if (keyword < 0) return found
    // A stream follows its dictionary directly ("<< … >> stream" and an end of line); anything else is not one.
    const before = text.slice(Math.max(0, keyword - 64), keyword)
    const after = text.slice(keyword + 6, keyword + 8)
    if (!/^(\r\n|\n|\r)/.test(after) || !/>>[\0\t\n\f\r ]*$/.test(before)) {
      at = keyword + 6
      continue
    }
    if (found.length >= MAX_STREAMS) return null
    const start = keyword + 6 + (after.startsWith("\r\n") ? 2 : 1)
    const end = text.indexOf("endstream", start)
    if (end < 0) return null
    const window = text.slice(Math.max(0, keyword - 4096), keyword)
    const obj = Math.max(window.lastIndexOf(" obj"), window.lastIndexOf("\nobj"))
    found.push({ dict: window.slice(obj < 0 ? 0 : obj), start, end })
    at = end + 9
  }
}

/** null when the PDF may go on to the malware scan; otherwise why not. */
export function checkPdf(bytes: Uint8Array): PdfProblem | null {
  const text = Buffer.from(bytes).toString("latin1")
  if (!/^%PDF-(1\.[0-7]|2\.0)[\0\t\n\f\r ]/.test(text)) return "pdf_unreadable"
  if (!text.slice(-2048).includes("%%EOF")) return "pdf_unreadable"
  const found = streams(text)
  if (!found) return "pdf_unreadable"
  // The names outside stream data (stream data is bytes, not syntax).
  let outside = ""
  let from = 0
  for (const s of found) {
    outside += `${text.slice(from, s.start)} `
    from = s.end
  }
  outside += text.slice(from)
  // A comment that names the file's structure, or sits between a dictionary and "stream", could hide objects from a
  // reading like this one: refused.
  if (/%[^\r\n]*?(stream|endobj|trailer|xref|\bobj\b)/.test(outside)) return "pdf_unreadable"
  if (/>>[\0\t\n\f\r ]*%[^\r\n]*[\r\n]+[\0\t\n\f\r ]*stream/.test(outside)) return "pdf_unreadable"
  const names = pdfNames(outside)
  if (names.includes("Encrypt")) return "pdf_encrypted"
  if (names.some((name) => ACTIVE.has(name))) return "pdf_active"
  // Object streams (a /Type /ObjStm, or any stream with /N and /First) hold objects a reader parses like any other:
  // inflate them (one Flate at most, no predictor) and look again.
  let inflated = 0
  for (const s of found) {
    const dictNames = pdfNames(s.dict)
    const objStm =
      dictNames.includes("ObjStm") || (dictNames.includes("N") && dictNames.includes("First"))
    if (!objStm) continue
    const filter = /\/Filter[\0\t\n\f\r ]*(\[[^\]]*\]|\/[^\0\t\n\f\r /[\]()<>{}%]+)/.exec(s.dict)
    const filters = filter ? pdfNames(filter[1]!) : []
    if (filters.length > 1 || filters.some((f) => !FLATE.has(f)) || dictNames.includes("Predictor"))
      return "pdf_unreadable" // a stream this check cannot read is refused, not trusted
    // The end of line before "endstream" is not part of the data (ISO 32000-1, 7.3.8.1).
    const raw = Buffer.from(text.slice(s.start, s.end).replace(/\r?\n$/, ""), "latin1")
    let body: Buffer
    try {
      body = filters.length ? inflateSync(raw, { maxOutputLength: MAX_STREAM }) : raw
    } catch {
      return "pdf_unreadable" // broken, or past the bound
    }
    inflated += body.byteLength
    if (inflated > MAX_INFLATED) return "pdf_unreadable"
    const objects = body.toString("latin1")
    if (/%[^\r\n]*?(stream|endobj|\bobj\b)/.test(objects)) return "pdf_unreadable"
    if (hasActive(objects)) return "pdf_active"
    if (pdfNames(objects).includes("Encrypt")) return "pdf_encrypted"
  }
  return null
}
