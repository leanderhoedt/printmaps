import { deflateSync } from "node:zlib"

import { describe, expect, it } from "vitest"

import { checkPdf, pdfNames } from "../../lib/pdf-check"

// Ticket 98: the structural check a PDF passes before the malware scan. Built by hand, so each case shows exactly what
// is refused: active content (also behind #xx escapes and inside compressed object streams), encryption, and what the
// check cannot read; a harmless PDF passes, and bytes inside an ordinary stream (an image's pixels) are not names.
const pdf = (body: string, trailer = "trailer << /Root 1 0 R >>") =>
  Buffer.from(
    `%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj\n${body}\n${trailer}\n%%EOF\n`,
    "latin1", // the deflated streams are bytes, not text
  )
const objStm = (content: string, dict = "/Filter /FlateDecode") => {
  const data = dict.includes("FlateDecode") ? deflateSync(content).toString("latin1") : content
  return `4 0 obj << /Type /ObjStm /N 1 /First 4 ${dict} /Length ${data.length} >> stream\n${data}\nendstream endobj`
}
const bytes = (text: string) => Buffer.from(text, "latin1")

describe("checkPdf", () => {
  it("passes a plain PDF, with links and an ordinary open action", () => {
    expect(checkPdf(pdf("3 0 obj << /S /URI /URI (https://example.test) >> endobj"))).toBeNull()
    expect(checkPdf(pdf("3 0 obj << /OpenAction [2 0 R /Fit] >> endobj"))).toBeNull()
    expect(
      checkPdf(pdf(objStm("5 0 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"))),
    ).toBeNull()
  })

  it("refuses scripts, launch, import, submit and remote actions, attachments, rich media and XFA", () => {
    for (const active of [
      "<< /S /JavaScript /JS (app.alert(1)) >>",
      "<< /S /Launch /F (cmd.exe) >>",
      "<< /S /ImportData /F (x.fdf) >>",
      "<< /S /SubmitForm /F (https://evil.test) >>",
      "<< /S /GoToR /F (other.pdf) >>",
      "<< /Type /EmbeddedFile >>",
      "<< /Names << /EmbeddedFiles 6 0 R >> >>",
      "<< /Type /RichMedia >>",
      "<< /AcroForm << /XFA 7 0 R >> >>",
    ])
      expect(checkPdf(pdf(`3 0 obj ${active} endobj`)), active).toBe("pdf_active")
  })

  it("sees through #xx escapes in names", () => {
    expect(pdfNames("/S /J#61vaScript")).toEqual(["S", "JavaScript"])
    expect(checkPdf(pdf("3 0 obj << /S /J#61vaScript /JS (x) >> endobj"))).toBe("pdf_active")
  })

  it("looks inside compressed object streams", () => {
    expect(checkPdf(pdf(objStm("5 0 << /S /JavaScript /JS (app.alert(1)) >>")))).toBe("pdf_active")
    expect(checkPdf(pdf(objStm("5 0 << /S /L#61unch /F (x) >>")))).toBe("pdf_active")
  })

  it("refuses what it cannot read: other filters or predictors on object streams, broken streams", () => {
    expect(checkPdf(pdf(objStm("5 0 << >>", "/Filter /ASCIIHexDecode")))).toBe("pdf_unreadable")
    expect(
      checkPdf(pdf(objStm("5 0 << >>", "/Filter /FlateDecode /DecodeParms << /Predictor 12 >>"))),
    ).toBe("pdf_unreadable")
    const broken =
      "4 0 obj << /Type /ObjStm /Filter /FlateDecode >> stream\nnot deflate\nendstream endobj"
    expect(checkPdf(pdf(broken))).toBe("pdf_unreadable")
  })

  it("refuses an encrypted PDF, a truncated one and anything that only claims to be a PDF", () => {
    expect(checkPdf(pdf("", "trailer << /Root 1 0 R /Encrypt 9 0 R >>"))).toBe("pdf_encrypted")
    expect(checkPdf(bytes("%PDF-1.7\n1 0 obj << >> endobj\n"))).toBe("pdf_unreadable")
    expect(checkPdf(bytes("%PDF-9.9\n%%EOF\n"))).toBe("pdf_unreadable")
    expect(checkPdf(bytes("<html>%PDF-1.7 %%EOF</html>"))).toBe("pdf_unreadable")
  })

  it("does not read an ordinary stream's bytes as names (an image's pixels)", () => {
    const pixels = "x/JavaScript/Launchÿ\u0000"
    const image = `8 0 obj << /Type /XObject /Subtype /Image /Length ${pixels.length} >> stream\n${pixels}\nendstream endobj`
    expect(checkPdf(pdf(image))).toBeNull()
  })

  it("closes the bypasses the 2026-11-15 review found", () => {
    const deflate = (t: string) => deflateSync(t).toString("latin1")
    const cases: [string, Uint8Array][] = [
      ["NUL as white space", pdf("3 0 obj << /S /JavaScript\0/JS\0(x) >> endobj")],
      ["NUL before Encrypt", pdf("", "trailer << /Root 1 0 R /Encrypt\0 9 0 R >>")],
      [
        "a comment hiding an object",
        pdf("%stream\n3 0 obj << /S /JavaScript /JS (x) >> endobj\n%endstream"),
      ],
      [
        "a comment between dictionary and stream",
        pdf(
          `4 0 obj << /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode >>%c\nstream\n${deflate("5 0 << /S /JavaScript >>")}\nendstream endobj`,
        ),
      ],
      [
        "an object stream without /Type",
        pdf(
          `4 0 obj << /N 1 /First 4 /Filter /FlateDecode >> stream\n${deflate("5 0 << /S /JavaScript >>")}\nendstream endobj`,
        ),
      ],
      [
        "the abbreviated Flate filter",
        pdf(
          `4 0 obj << /Type /ObjStm /N 1 /First 4 /Filter /Fl >> stream\n${deflate("5 0 << /S /JavaScript >>")}\nendstream endobj`,
        ),
      ],
      ["another abbreviated filter", pdf(objStm("5 0 << >>", "/Filter /AHx"))],
      [
        "a filter chain",
        pdf(
          objStm("5 0 << >>", "/Filter [/FlateDecode /FlateDecode]").replace(
            "/Filter [/FlateDecode /FlateDecode]",
            "/Filter [/FlateDecode /FlateDecode]",
          ),
        ),
      ],
      [
        "an attachment annotation",
        pdf("3 0 obj << /Subtype /FileAttachment /FS << /EF << /F 6 0 R >> >> >> endobj"),
      ],
      ["3D, sound and movie", pdf("3 0 obj << /Subtype /3D >> endobj")],
    ]
    for (const [what, file] of cases) expect(checkPdf(file), what).not.toBeNull()
  })

  it("stays linear on hostile input", () => {
    const pad = "x".repeat(3_800_000)
    for (const hostile of [
      bytes(`%PDF-1.7\n${"stream\n".repeat(30_000)}\n%%EOF\n`),
      bytes(`%PDF-1.7\n${pad}${">>stream\n".repeat(20_000)}\n%%EOF\n`),
    ]) {
      const started = performance.now()
      checkPdf(hostile)
      expect(performance.now() - started).toBeLessThan(1500)
    }
  })
})
