// Ticket 50 (TEST-SEAMS S5): writes the media fixtures next to this file. Run: `node tests/fixtures/media/make.mjs`.
// M-OK.jpg: a plain 800 × 600 JPEG carrying a camera make and a GPS position (Ghent) in its EXIF, which the upload must
// strip. M-FAKE.png: HTML bytes behind a .png name. M-ANIM.gif: a two-frame animated GIF. M-BIG.jpg (12 MB) is made
// in the test itself, to keep the repository small.
import { writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import sharp from "sharp"

const here = dirname(fileURLToPath(import.meta.url))
const ok = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#2f5d8a" } })
  .jpeg({ quality: 80 })
  .withExif({
    IFD0: { Make: "FixtureCam", Model: "M-OK", Copyright: "Print Shop Atlas tests" },
    IFD3: {
      GPSLatitudeRef: "N",
      GPSLatitude: "51/1 3/1 0/1",
      GPSLongitudeRef: "E",
      GPSLongitude: "3/1 43/1 0/1",
    },
  })
  .toBuffer()
writeFileSync(join(here, "M-OK.jpg"), ok)
writeFileSync(
  join(here, "M-FAKE.png"),
  "<!doctype html><html><body><script>alert('not an image')</script></body></html>\n",
)
const frame = (colour) =>
  sharp({ create: { width: 64, height: 64, channels: 4, background: colour } })
    .png()
    .toBuffer()
const anim = await sharp([await frame("#c0392b"), await frame("#2f5d8a")], {
  join: { animated: true },
})
  .gif({ delay: [200, 200], loop: 0 })
  .toBuffer()
writeFileSync(join(here, "M-ANIM.gif"), anim)
