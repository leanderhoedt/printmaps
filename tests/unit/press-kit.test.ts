import { existsSync, readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { LOGO_FILES } from "../../lib/press"

// Ticket 46: the press kit offers the approved files only. Every file in public/brand is a byte-identical copy of an
// approved file in docs/brand/logo (LOGO-SPEC §4), every download and preview exists, and each PNG has the size the
// page states.
const root = new URL("../../", import.meta.url)
const approved = (name: string) =>
  [`docs/brand/logo/${name}`, `docs/brand/logo/png/${name}`].find((path) =>
    existsSync(new URL(path, root)),
  )

describe("press kit logo files", () => {
  it.each(readdirSync(new URL("public/brand/", root)))(
    "public/brand/%s is a copy of an approved file",
    (name) => {
      const source = approved(name)
      expect(source, name).toBeDefined()
      expect(readFileSync(new URL(`public/brand/${name}`, root))).toEqual(
        readFileSync(new URL(source!, root)),
      )
    },
  )

  it("lists files that exist, with their true pixel sizes", () => {
    for (const entry of LOGO_FILES) {
      expect(existsSync(new URL(`public${entry.preview.src}`, root)), entry.preview.src).toBe(true)
      for (const file of entry.files) {
        const bytes = readFileSync(new URL(`public${file.href}`, root))
        if (file.href.endsWith(".png"))
          // PNG IHDR: width and height, big-endian, at bytes 16 and 20.
          expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], file.href).toEqual([
            file.width,
            file.height,
          ])
        else expect(bytes.toString("utf8"), file.href).toMatch(/^<svg[\s>]/)
      }
    }
  })
})
