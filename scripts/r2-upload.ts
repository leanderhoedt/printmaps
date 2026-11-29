// Upload one large file to R2 through its S3 API, in parts (MAP-TILES.md step 3: a basemap archive is far above the
// 300 MB a single request may carry). Used by .github/workflows/tiles.yml, so the archive never passes through a
// laptop. `node scripts/r2-upload.ts <file> <key>` with TILES_R2_ENDPOINT (https://<account id>.r2.cloudflarestorage.com),
// TILES_R2_BUCKET, TILES_R2_ACCESS_KEY_ID and TILES_R2_SECRET_ACCESS_KEY: the tile bucket's own token, never the app's.
// 64 MiB parts, 4 at a time, each tried 3 times; on failure the upload is aborted, so no half archive is left. Prints
// progress and sizes only.
import { openSync, readSync, statSync } from "node:fs"

import { AwsClient } from "aws4fetch"

const [file, key] = process.argv.slice(2)
const { TILES_R2_ENDPOINT, TILES_R2_BUCKET, TILES_R2_ACCESS_KEY_ID, TILES_R2_SECRET_ACCESS_KEY } =
  process.env
if (
  !file ||
  !key ||
  !TILES_R2_ENDPOINT ||
  !TILES_R2_BUCKET ||
  !TILES_R2_ACCESS_KEY_ID ||
  !TILES_R2_SECRET_ACCESS_KEY
) {
  console.error(
    "Usage: node scripts/r2-upload.ts <file> <key>, with TILES_R2_ENDPOINT, TILES_R2_BUCKET, TILES_R2_ACCESS_KEY_ID and TILES_R2_SECRET_ACCESS_KEY set.",
  )
  process.exit(1)
}

const client = new AwsClient({
  accessKeyId: TILES_R2_ACCESS_KEY_ID,
  secretAccessKey: TILES_R2_SECRET_ACCESS_KEY,
  service: "s3",
  region: "auto",
  retries: 0,
})
const url = `${TILES_R2_ENDPOINT}/${TILES_R2_BUCKET}/${key.split("/").map(encodeURIComponent).join("/")}`
const PART = 64 * 2 ** 20
const size = statSync(file).size
const parts = Math.ceil(size / PART)

const created = await client.fetch(`${url}?uploads`, { method: "POST" })
const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(await created.text())?.[1]
if (!created.ok || !uploadId) throw new Error(`Starting the upload failed (${created.status})`)
const upload = `${url}?uploadId=${encodeURIComponent(uploadId)}`
console.log(`${(size / 2 ** 30).toFixed(2)} GiB in ${parts} parts`)

const fd = openSync(file, "r")
const etags: string[] = []
let next = 0
const worker = async () => {
  while (next < parts) {
    const n = next++
    const length = Math.min(PART, size - n * PART)
    const bytes = Buffer.alloc(length)
    readSync(fd, bytes, 0, length, n * PART)
    for (let attempt = 1; ; attempt++) {
      const res = await client.fetch(`${upload}&partNumber=${n + 1}`, {
        method: "PUT",
        body: bytes,
      })
      await res.body?.cancel()
      const etag = res.headers.get("etag")
      if (res.ok && etag) {
        etags[n] = etag
        if ((n + 1) % 10 === 0 || n + 1 === parts) console.log(`part ${n + 1} of ${parts}`)
        break
      }
      if (attempt === 3) throw new Error(`Part ${n + 1} failed (${res.status})`)
    }
  }
}
try {
  await Promise.all([worker(), worker(), worker(), worker()])
} catch (error) {
  await client.fetch(upload, { method: "DELETE" })
  throw error
}

const partsXml = etags
  .map((e, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${e}</ETag></Part>`)
  .join("")
const done = await client.fetch(upload, {
  method: "POST",
  body: `<CompleteMultipartUpload>${partsXml}</CompleteMultipartUpload>`,
  headers: { "content-type": "application/xml" },
})
const answer = await done.text()
if (!done.ok || answer.includes("<Error>"))
  throw new Error(`Completing the upload failed (${done.status})`)
const head = await client.fetch(url, { method: "HEAD" })
const stored = Number(head.headers.get("content-length"))
if (stored !== size) throw new Error(`Stored ${stored} bytes, expected ${size}`)
console.log(`Stored ${key}: ${stored} bytes`)
