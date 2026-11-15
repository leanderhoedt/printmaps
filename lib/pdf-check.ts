import { inflateSync } from "node:zlib"

/*
 * Ticket 98 (claim evidence; OWASP File Upload Cheat Sheet): a structural check of a PDF before it is scanned and kept.
 * Nothing here renders or runs the file: it reads its bytes as text and inflates its object streams (where PDF objects
 * can hide), within fixed bounds. A PDF passes only when it is a whole, unencrypted PDF with no active content: no
 * JavaScript, no launch, import or submit actions, no remote go-to, no embedded files, no rich media, no XFA forms. What
 * it cannot inspect (an object stream with another filter or a predictor) is refused, not trusted. A malware scan
 * (lib/malware-scan.ts) follows; this check does not replace it.
 */

/** Names that make a PDF do something beyond showing pages (exact: PDF names are case-sensitive). */
const ACTIVE = new Set([
  "JavaScript",
  "JS",
  "Launch",
  "EmbeddedFile",
  "EmbeddedFiles",
  "RichMedia",
  "XFA",
  "SubmitForm",
  "ImportData",
  "GoToE",
  "GoToR",
])
const MAX_STREAM = 20 * 1024 * 1024
const MAX_INFLATED = 50 * 1024 * 1024
const MAX_STREAMS = 20_000

export type PdfProblem = "pdf_active" | "pdf_encrypted" | "pdf_unreadable"

/** Every PDF name in `text`, with `#xx` escapes decoded (`/J#61vaScript` is `/JavaScript`). */
export function pdfNames(text: string): string[] {
  return [...text.matchAll(/\/([^\s/[\]()<>{}%]+)/g)].map((m) =>
    m[1]!.replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))),
  )
}

const hasActive = (text: string) => pdfNames(text).some((name) => ACTIVE.has(name))

/** null when the PDF may go on to the malware scan; otherwise why not. */
export function checkPdf(bytes: Uint8Array): PdfProblem | null {
  const text = Buffer.from(bytes).toString("latin1")
  if (!/^%PDF-(1\.[0-7]|2\.0)\b/.test(text)) return "pdf_unreadable"
  if (!text.slice(-2048).includes("%%EOF")) return "pdf_unreadable"
  const names = pdfNames(text.replace(/stream\r?\n[\s\S]*?endstream/g, "stream endstream"))
  if (names.includes("Encrypt")) return "pdf_encrypted"
  if (names.some((name) => ACTIVE.has(name))) return "pdf_active"
  // Object streams hold objects a reader parses like any other: inflate them and look again.
  let inflated = 0
  let streams = 0
  for (const m of text.matchAll(/>>\s*stream\r?\n/g)) {
    if (++streams > MAX_STREAMS) return "pdf_unreadable"
    // The stream's dictionary: from its object's "obj" keyword to the stream keyword (bounded).
    const at = m.index!
    const from = Math.max(text.lastIndexOf(" obj", at), text.lastIndexOf("\nobj", at), at - 4096)
    const dictNames = pdfNames(text.slice(from, at))
    if (!dictNames.includes("ObjStm")) continue
    const start = at + m[0].length
    const end = text.indexOf("endstream", start)
    if (end < 0) return "pdf_unreadable"
    const filters = dictNames.filter((n) => n.endsWith("Decode"))
    if (filters.some((f) => f !== "FlateDecode") || dictNames.includes("Predictor"))
      return "pdf_unreadable" // a stream this check cannot read is refused, not trusted
    // The end of line before "endstream" is not part of the data (ISO 32000-1, 7.3.8.1).
    const raw = Buffer.from(text.slice(start, end).replace(/\r?\n$/, ""), "latin1")
    let body: Buffer
    try {
      body = filters.length ? inflateSync(raw, { maxOutputLength: MAX_STREAM }) : raw
    } catch {
      return "pdf_unreadable" // broken, or past the bound
    }
    inflated += body.byteLength
    if (inflated > MAX_INFLATED) return "pdf_unreadable"
    if (hasActive(body.toString("latin1"))) return "pdf_active"
  }
  return null
}
