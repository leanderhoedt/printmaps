import "server-only"

import { createHash } from "node:crypto"

import sharp, { type Metadata, type OutputInfo } from "sharp"

import { derivativeWidths } from "./names"

/*
 * Ticket 50 (FR-016; docs/03 "Media"; docs/05 "File upload"; TEST-SEAMS S5): an uploaded image, checked and made
 * anew. The first bytes name its type (JPEG, PNG, WebP, or a still GIF, which becomes a PNG), never its name or the
 * type the browser declared; SVG and every other format are refused. sharp (pinned) decodes it with a pixel limit and
 * fails on a damaged file, an animation is refused, and the stored derivative is encoded afresh, turned upright, in
 * sRGB and without EXIF, GPS, XMP or any other metadata (sharp keeps none unless asked).
 */

/** 4 MiB: Vercel takes 4.5 MB per request. ponytail: upload straight to the media store (ADR-0011's R2 driver) to raise it. */
export const MAX_MEDIA_BYTES = 4 * 1024 * 1024
const MIN_SIDE = 64
const MAX_SIDE = 8000
const MAX_PIXELS = 40_000_000

export type MediaProblem =
  | "unsupported_type"
  | "too_large"
  | "animated_not_allowed"
  | "too_small"
  | "too_wide"
  | "unreadable"

type Format = "jpeg" | "png" | "webp" | "gif"
export type Processed = {
  bytes: Buffer
  contentType: "image/jpeg" | "image/png" | "image/webp"
  ext: "jpg" | "png" | "webp"
  width: number
  height: number
  sha256: string
}

const ascii = (b: Uint8Array, from: number, to: number) =>
  String.fromCharCode(...b.subarray(from, to))

/** The type the file's first bytes name, or null. */
export function sniff(b: Uint8Array): Format | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg"
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "png"
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return "webp"
  if (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a") return "gif"
  return null
}

/** An animated PNG names its frames (`acTL`) before its image data; libvips reads only the first frame. */
const animatedPng = (b: Uint8Array) => {
  const bytes = Buffer.from(b.buffer, b.byteOffset, b.byteLength)
  const control = bytes.indexOf("acTL")
  return control !== -1 && control < bytes.indexOf("IDAT")
}

const OUTPUT = {
  jpeg: { contentType: "image/jpeg", ext: "jpg" },
  png: { contentType: "image/png", ext: "png" },
  webp: { contentType: "image/webp", ext: "webp" },
  gif: { contentType: "image/png", ext: "png" },
} as const

export async function processImage(
  input: Uint8Array,
): Promise<Processed | { problem: MediaProblem }> {
  if (input.byteLength > MAX_MEDIA_BYTES) return { problem: "too_large" }
  const format = sniff(input)
  if (!format) return { problem: "unsupported_type" }
  const options = { limitInputPixels: MAX_PIXELS, failOn: "error" } as const
  let meta: Metadata
  try {
    meta = await sharp(input, { ...options, animated: true }).metadata()
  } catch {
    return { problem: "unreadable" }
  }
  if (meta.format !== format) return { problem: "unsupported_type" }
  if ((meta.pages ?? 1) > 1 || (format === "png" && animatedPng(input)))
    return { problem: "animated_not_allowed" }
  const { width, height } = meta.autoOrient
  if (width < MIN_SIDE || height < MIN_SIDE) return { problem: "too_small" }
  if (width > MAX_SIDE || height > MAX_SIDE) return { problem: "too_wide" }
  const image = sharp(input, options).autoOrient()
  const out =
    format === "jpeg"
      ? image.jpeg({ quality: 85, mozjpeg: true })
      : format === "webp"
        ? image.webp({ quality: 85 })
        : image.png({ compressionLevel: 9 })
  let data: Buffer
  let info: OutputInfo
  try {
    ;({ data, info } = await out.toBuffer({ resolveWithObject: true }))
  } catch {
    return { problem: "unreadable" }
  }
  // A still GIF made into a PNG can grow past the limit.
  if (data.byteLength > MAX_MEDIA_BYTES) return { problem: "too_large" }
  return {
    bytes: data,
    ...OUTPUT[format],
    width: info.width,
    height: info.height,
    sha256: createHash("sha256").update(data).digest("hex"),
  }
}

/** The approved image's derivatives (a checked, stored original): WebP at each width, upright, no metadata. */
export async function makeDerivatives(original: Uint8Array) {
  const { width } = await sharp(original, { limitInputPixels: MAX_PIXELS }).metadata()
  return Promise.all(
    derivativeWidths(width).map(async (w) => ({
      width: w,
      bytes: await sharp(original, { limitInputPixels: MAX_PIXELS, failOn: "error" })
        .resize({ width: w, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer(),
    })),
  )
}

/**
 * The name shown to staff for an upload: its last path part, letters, digits, spaces, dots, dashes and underscores
 * only, at most 120 characters. The stored file is named by a fresh id, never by this.
 */
export function cleanFileName(name: string, fallback = "image") {
  const base = name.split(/[\\/]/).pop() ?? ""
  const clean = base
    .normalize("NFC")
    .replace(/[^\p{L}\p{N} ._-]+/gu, "_")
    .replace(/^[.\s]+/, "")
    .trim()
    .slice(0, 120)
  return clean || fallback
}
