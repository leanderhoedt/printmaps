# 99: The R2 storage adapter, verified locally (hosted gate apart)

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** M
**Status:** ready-for-human
**Blocked by:** 54 (Approved media on profiles)
**Sources:** ADR-0011 (accepted 2026-11-15, D-070) · D-067 (R2 selected) · owner instruction 2026-11-15 ("implement the actual storage adapter … isolated local R2 simulation or S3-compatible testing environment … leave an explicit hosted R2 verification gate")

**What to build:** The media store's R2 driver behind the existing store functions: separate private media and evidence buckets through R2's S3 API, credentials on the server, tested against an isolated local S3-compatible store; the hosted check left as a gate.

**Demo:** With `MEDIA_STORE=r2` against the local store: upload, approve and view an image; take it down and the old URL answers 404; a claim document lands only in the evidence bucket.

## Boundaries
- **In:** `lib/media/r2.ts`, the driver seam in `lib/media/store.ts` (same exported functions; the disk driver unchanged in behaviour), compose profile `storage`, CI step, `docs/operations/R2-STORAGE.md`, env documentation.
- **Out:** provisioning buckets or tokens (the owner's Cloudflare account); the tile bucket's pipeline (ticket 22).

## Acceptance criteria
- [x] Upload, read, delete, existence (a missing object is ENOENT), list and copy work through the S3 API; no object is ever replaced.
- [x] Unapproved media stay private; approved derivatives are reachable only through the app's route, `private, no-store`; a withdrawal or takedown revokes access at once, also for URLs obtained before.
- [x] Claim evidence never enters the media bucket; the retention purge deletes evidence objects.
- [x] Bad credentials, an unreachable endpoint or a missing setting fail safely, without naming keys or secrets.
- [x] Concurrent operations; credentials and permissions documented; the hosted verification gate written.

## Verification
- `tests/integration/r2-store.test.ts` (local S3-compatible store); the disk driver's tests (`media`, `claim-documents`, `share-media`) unchanged; two-axis `/code-review`.

## Definition of done
- [x] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met; **hosted R2 verified** only through the gate in `docs/operations/R2-STORAGE.md` (ticket 66).

## Comments
- **Built (Claude, 2026-11-15), main `55c064e2`, `40e6a170`:** `lib/media/r2.ts` and the driver seam in `lib/media/store.ts`; migration 0046 (`media_orphans`) and the retention job's sweep: a withdrawal, takedown or purge now commits its record first and deletes files after, so revocation never waits on the store. Evidence: `tests/integration/r2-store.test.ts` 8 against an isolated local S3-compatible store (MinIO, compose profile `storage`), the media tests on the disk driver, the full E2E of 18:20 UTC and the final one on main `c930880d` (1421 passed, 2 failed after database timeouts under host load, 14 did not run; LANE-LOG). Review: no critical or high; mediums fixed (hidden retries, a store outage answered as a silent 404, revocation depending on storage, a hosted gate not runnable as written).
  - **Status ready-for-human:** every criterion holds locally; the hosted part needs the owner's authorised Cloudflare account: `docs/operations/R2-STORAGE.md` "Hosted verification gate" (dedicated test buckets, `R2_TEST_*`, R2's `If-None-Match` checked there). Local results are not proof of hosted R2.
