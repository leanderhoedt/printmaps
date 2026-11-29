# Cloudflare R2: media and claim-evidence storage (ticket 99, ADR-0011)

**State (2026-11-15):** the R2 driver is built and tested against an isolated local S3-compatible store. **Hosted R2 is
not verified:** no authorised Cloudflare account exists for Print Shop Atlas (never Ella's or PREPTA's). Production stays
on no media store (uploads off) until the gate below passes with the owner's account.

## Buckets (all private; no public access, no `r2.dev` URL, no custom domain, no listing for anyone but the app)

| Bucket | Holds | Written by | Read by |
|---|---|---|---|
| media (`R2_MEDIA_BUCKET`) | `private/<uuid>.<ext>`: every upload, kept as re-encoded; `public/<uuid>.<ext>` and `public/<uuid>-<width>.webp`: approved files and their derivatives | the app (upload, approval, takedown, retention) | the app only; `/media/[file]` checks approval, rights, publication and erasure in the database on every request and answers `private, no-store` |
| claim evidence (`R2_EVIDENCE_BUCKET`) | `<uuid>.pdf|jpg|png`: claim documents | the app (claimant upload) | the app only, for a stepped-up editor's signed link (ticket 53, 98) |
| tiles (ticket 22) | the map's vector tiles | the tile pipeline (`workers/tiles`) | the tile Worker; not read by the app |

The media and evidence buckets are never the same (the app refuses that configuration). Object keys are fresh ids,
never an uploaded name.

## Configuration (server-side only; never `NEXT_PUBLIC_`)

`MEDIA_STORE=r2`, `R2_ENDPOINT=https://<account id>.r2.cloudflarestorage.com`, `R2_REGION=auto`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_MEDIA_BUCKET`, `R2_EVIDENCE_BUCKET`. Missing or malformed: the store is
off and the upload forms say uploads aren't available (fail closed). Plain `http` is accepted only for a local endpoint.

## Credentials and permissions

- One **R2 API token** for the app, "Object Read & Write", **scoped to the media and evidence buckets only** (not the
  account, not the tile bucket). The app needs `PutObject` (with `If-None-Match: *`: a key is never overwritten),
  `GetObject`, `DeleteObject`, `CopyObject` (approval copies `private/` to `public/` in the media bucket) and
  `ListObjectsV2` (derivatives of one image; the evidence orphan sweep).
- A separate token for the tile pipeline, scoped to the tile bucket.
- Tokens stored only in the hosting provider's secret store (production and preview apart); rotation: issue a new token,
  deploy, revoke the old one; a leak: revoke at once, then rotate.
- No CORS rule (browsers never talk to R2), no lifecycle rule that could delete before the app's retention; bucket
  locks or versioning only if the owner decides (versioning would keep deleted objects: see "Deletion" below).

## Behaviour the tests prove (local S3 store, `tests/integration/r2-store.test.ts`, 7 tests)

Upload and read back; a put never replaces an object (one of five concurrent puts of the same key succeeds); an image
waiting for review stays in `private/` and the route serves nothing; an approved image's derivatives are served by the
route only (`image/webp`, `private, no-store`); a takedown makes the URL obtained before answer 404 at once and removes the
objects from both areas; a withdrawal leaves nothing; claim evidence goes to its own bucket, never the media bucket,
and the retention purge deletes it; ten concurrent uploads, publications and deletions; bad credentials, an unreachable
endpoint or a missing setting fail safely, with errors that name no key or secret, and the route serves nothing.

## Deletion

A delete removes the object from the bucket; the app can never serve it again (its record is gone and the route checks
the database first). With **versioning off** (the default; keep it off) R2 keeps no copy. Copies outside the atlas
(downloads, other sites' caches) are beyond its control (ADR-0011).

## Hosted verification gate (needs the owner's authorised Cloudflare account; ticket 66)

1. Create the three buckets in the owner's account (EU jurisdiction if the owner chooses), public access off. Done
   2026-11-29: `printshopmap-media` and `printshopmap-evidence` in the EU jurisdiction (the owner's choice),
   `printshopmap-tiles` in Western Europe.
2. Issue the scoped tokens; set the variables in a **preview** environment, not production.
3. Make two **dedicated, empty test buckets** and a token scoped to them; run `tests/integration/r2-store.test.ts` with
   `R2_TEST_ENDPOINT`, `R2_TEST_REGION=auto`, `R2_TEST_ACCESS_KEY_ID`, `R2_TEST_SECRET_ACCESS_KEY`, `R2_TEST_MEDIA_BUCKET`
   and `R2_TEST_EVIDENCE_BUCKET` (the test then makes no bucket and empties those two after). It must pass in full;
   in particular **a second put of the same key is refused (412) and the bytes are unchanged**: R2's support for
   `If-None-Match` on PutObject is checked here, not assumed from the local store.
4. On the preview deployment: upload, approve, view, take down; check the old URL answers 404 and the objects are gone;
   check `curl` to the bucket's S3 URL without credentials is refused; check no `r2.dev` URL is enabled.
5. Record the results in STATUS; only then may the owner switch production's `MEDIA_STORE`.
