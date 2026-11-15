import "server-only"

import { AwsClient } from "aws4fetch"

import type { Bucket, Driver } from "./store"

/*
 * Ticket 99 (ADR-0011, D-067, D-070): the Cloudflare R2 driver of the media store, through R2's S3-compatible API
 * (path-style requests signed with SigV4; aws4fetch, as Cloudflare's R2 docs use). Credentials stay on the server
 * (never a NEXT_PUBLIC_ variable). Separate private buckets: shop media (`private/` and `public/` keys, the app delivers
 * them with its own checks) and claim evidence; the tile bucket is named for the tile pipeline (ticket 22) and never
 * read here. Nothing is listed publicly, no object URL is handed out: the app reads and serves. A put never replaces an
 * object (`If-None-Match: *`). Every request has a 10-second limit; an error names the operation and status, never a
 * key or a credential. Locally and in CI the same code runs against an S3-compatible store (compose profile `storage`);
 * that is not proof of hosted R2 behaviour (ticket 66's gate).
 */

export type R2Config = {
  endpoint: string
  region: string
  accessKeyId: string
  secretAccessKey: string
  buckets: Record<Bucket, string>
}

const BUCKET = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/

/** The configuration from the environment, or null when anything is missing or malformed (the store is then off). */
export function r2Config(env: NodeJS.ProcessEnv = process.env): R2Config | null {
  const {
    R2_ENDPOINT: endpoint,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
    R2_MEDIA_BUCKET: media,
    R2_EVIDENCE_BUCKET: evidence,
  } = env
  if (!endpoint || !accessKeyId || !secretAccessKey || !media || !evidence) return null
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return null
  }
  const local = url.hostname === "127.0.0.1" || url.hostname === "localhost"
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null // plain http only locally
  if (!BUCKET.test(media) || !BUCKET.test(evidence) || media === evidence) return null
  return {
    endpoint: url.origin,
    region: env.R2_REGION || "auto",
    accessKeyId,
    secretAccessKey,
    buckets: { media, evidence },
  }
}

const notFound = () => Object.assign(new Error("No such object"), { code: "ENOENT" })
const failed = (op: string, status: number) =>
  Object.assign(new Error(`R2 ${op} failed (${status})`), { code: "ESTORE", status })

/** The driver for one configuration. */
export function r2Driver(config: R2Config): Driver {
  const client = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    service: "s3",
    region: config.region,
  })
  const url = (bucket: Bucket, key = "") =>
    `${config.endpoint}/${config.buckets[bucket]}/${key.split("/").map(encodeURIComponent).join("/")}`
  const send = (input: string, init: RequestInit = {}) =>
    client.fetch(input, { ...init, signal: AbortSignal.timeout(10_000) })

  return {
    async put(bucket, key, bytes, contentType) {
      const res = await send(url(bucket, key), {
        method: "PUT",
        body: new Uint8Array(bytes),
        headers: { "content-type": contentType, "if-none-match": "*" },
      })
      if (!res.ok) throw failed("put", res.status) // 412: the key exists, never replaced
    },
    async get(bucket, key) {
      const res = await send(url(bucket, key))
      if (res.status === 404) throw notFound()
      if (!res.ok) throw failed("get", res.status)
      return Buffer.from(await res.arrayBuffer())
    },
    async copy(bucket, from, to) {
      const res = await send(url(bucket, to), {
        method: "PUT",
        headers: { "x-amz-copy-source": `/${config.buckets[bucket]}/${from}` },
      })
      if (res.status === 404) throw notFound()
      if (!res.ok) throw failed("copy", res.status)
      // S3 can answer 200 with an error body for a copy.
      if ((await res.text()).includes("<Error>")) throw failed("copy", 500)
    },
    async remove(bucket, key) {
      const res = await send(url(bucket, key), { method: "DELETE" })
      if (!res.ok && res.status !== 404) throw failed("delete", res.status)
    },
    async list(bucket, prefix) {
      const found: { key: string; modified: number }[] = []
      let token: string | null = null
      do {
        const query = new URLSearchParams({ "list-type": "2", prefix })
        if (token) query.set("continuation-token", token)
        const res = await send(`${url(bucket)}?${query}`)
        if (!res.ok) throw failed("list", res.status)
        const xml = await res.text()
        for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
          const key = /<Key>([^<]*)<\/Key>/.exec(m[1]!)?.[1]
          const at = /<LastModified>([^<]*)<\/LastModified>/.exec(m[1]!)?.[1]
          if (key && at) found.push({ key: unescapeXml(key), modified: Date.parse(at) })
        }
        token = /<IsTruncated>true<\/IsTruncated>/.test(xml)
          ? (/<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml)?.[1] ?? null)
          : null
      } while (token)
      return found
    },
  }
}

const unescapeXml = (text: string) =>
  text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&")
