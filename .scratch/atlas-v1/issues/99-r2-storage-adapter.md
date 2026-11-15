# 99: The R2 storage adapter, verified locally (hosted gate apart)

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 54 (Approved media on profiles)
**Sources:** ADR-0011 (accepted 2026-11-15, D-070) · D-067 (R2 selected) · owner instruction 2026-11-15 ("implement the actual storage adapter … isolated local R2 simulation or S3-compatible testing environment … leave an explicit hosted R2 verification gate")

**What to build:** The media store's R2 driver behind the existing store functions: separate private media and evidence buckets through R2's S3 API, credentials on the server, tested against an isolated local S3-compatible store; the hosted check left as a gate.

**Demo:** With `MEDIA_STORE=r2` against the local store: upload, approve and view an image; take it down and the old URL answers 404; a claim document lands only in the evidence bucket.

## Boundaries
- **In:** `lib/media/r2.ts`, the driver seam in `lib/media/store.ts` (same exported functions; the disk driver unchanged in behaviour), compose profile `storage`, CI step, `docs/operations/R2-STORAGE.md`, env documentation.
- **Out:** provisioning buckets or tokens (the owner's Cloudflare account); the tile bucket's pipeline (ticket 22).

## Acceptance criteria
- [ ] Upload, read, delete, existence (a missing object is ENOENT), list and copy work through the S3 API; no object is ever replaced.
- [ ] Unapproved media stay private; approved derivatives are reachable only through the app's route, `private, no-store`; a withdrawal or takedown revokes access at once, also for URLs obtained before.
- [ ] Claim evidence never enters the media bucket; the retention purge deletes evidence objects.
- [ ] Bad credentials, an unreachable endpoint or a missing setting fail safely, without naming keys or secrets.
- [ ] Concurrent operations; credentials and permissions documented; the hosted verification gate written.

## Verification
- `tests/integration/r2-store.test.ts` (local S3-compatible store); the disk driver's tests (`media`, `claim-documents`, `share-media`) unchanged; two-axis `/code-review`.

## Definition of done
- [ ] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met; **hosted R2 verified** only through the gate in `docs/operations/R2-STORAGE.md` (ticket 66).

## Comments
