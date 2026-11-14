# ADR-0011: Media store and public delivery (Cloudflare R2 behind the app's media route)

**Status:** Proposed for the owner (Claude, 2026-11-14, ticket 54). The store provider is the owner's decision of
2026-11-13 (D-067: Cloudflare R2); the delivery path below is Claude's proposal under it. Nothing is provisioned.
**Context:** FR-016, FR-034, FR-051; docs/03 "Media" and "Expired media rights: disable public file exposure quickly and
invalidate cache"; docs/05 copyright takedown; D-067 and its requirements; tickets 50 (upload and moderation), 53
(claim evidence) and 54 (approved media on profiles).

## Decision

1. **Store.** Media live in a Cloudflare R2 bucket of their own, on the Print Shop Atlas/PREPTA Cloudflare account (never
   the Ella account, never the PMTiles bucket):
   - **Private bucket**: no public access, no `r2.dev` URL, no custom domain, no listing for anyone but the app's
     credentials. The app reads and writes it through the S3-compatible API with a token scoped to that bucket alone.
   - **Two prefixes as today's two areas** (`lib/media/store.ts`): `private/` holds every upload (the checked original,
     re-encoded without metadata); `public/` holds what approval released: the approved original (kept for later uses,
     such as share images in ticket 63, and never served by the media route) and its derivatives. "Public" names what
     the app may use, not a bucket setting.
   - **Claim evidence** (ticket 53) goes in a second private bucket with its own token and a shorter retention, never
     beside shop photography.
2. **Versioned derivatives.** An approval makes WebP derivatives (480 and 960 px wide, never wider than the original),
   named by the record's id and the width (`{id}-{width}.webp`). A new upload is a new record with a new id, so a name
   never points at other bytes, and caches never serve a replaced image under an old name.
3. **Delivery through the app.** Visitors get images from `/media/{id}-{width}.webp`, a Route Handler that, on every
   request, asks the database whether the image may show (`public_media_file`: approved, allowed on the profile, rights
   recorded, listing published, nothing erased; migration 0039) and only then streams the object. Responses are
   `public, max-age=300, s-maxage=300`, `nosniff`, sandboxed. No other name is served, the original never.
4. **Removal.** A takedown (audited as `media.taken_down`), a withdrawal or a purge deletes the record, and the app
   deletes its objects inside the same database transaction before it commits (`lib/media/assets.ts`; object storage
   is not transactional, so a commit that fails after the deletion leaves a record without files: the route then
   answers 404 and the editor takes it down again). The listing's cache tags expire. Delivery of the bytes stops at once
   at the origin (the route asks the database); a shared cache may keep a copy of an image for at most five minutes, a
   visitor's browser as long. The profile page itself is cached per server instance (ADR-0007): the instance that took
   the action refreshes it at once, others within their cache lifetime (up to an hour), during which a cached page can
   keep the image's place and caption while the image no longer loads.
5. **No image optimiser.** Pages use the derivatives with `srcset`, not `next/image`, whose cache of optimised copies
   would outlive a takedown.

## Alternatives

- **A public bucket on a custom domain** (Cloudflare's CDN): the cheapest delivery, but every removal depends on a
  purge call succeeding, nothing checks rights per request, and it needs DNS on the production zone (not authorised).
- **A Cloudflare Worker in front of the private bucket** with a signed-URL or database check: as safe as the route and
  cheaper at scale, but a second deployment and runtime to secure and monitor; worth it only if image traffic grows.
- **Signed, expiring URLs straight to R2:** no per-request rights check once issued, and the URLs would end up in
  cached HTML.

## Consequences

- Every image request runs the media route (a function invocation and its transfer) and one small database query; the
  CDN absorbs repeats for five minutes. Revisit with traffic figures (see the trigger below).
- **Costs to report before any spending (D-067):** R2 bills storage (about $0.015 per GB-month after a free 10 GB),
  writes (class A) and reads (class B) per million after monthly free allowances, and no egress. At the expected size
  (a few hundred listings, a handful of images each, under 1 GB) R2 should stay within the free tier; the app's media
  route adds function invocations and transfer on the Vercel plan. Exact figures are checked on the provider's pricing
  pages when the account is opened.
- **Still to build when the account exists** (blocked: no authorised Cloudflare account, no credentials): the R2 driver
  behind the store's functions (`putPrivate`, `publish`, `publishDerivatives`, `readStored`, `unpublish`,
  `removeStored`), configured by environment (bucket, endpoint, scoped token in the secret store, never in the
  repository), and its integration tests against the real bucket. Until then `MEDIA_DIR` (local disk) is the only store
  and production uploads stay unavailable (the forms say so).

## Requirements affected

FR-016 (credit, `allowed_uses` on every render path, alt text), FR-034, FR-051 (retention deletes objects too), docs/03
and docs/05 as above; D-067's requirements (separate bucket, private by default, unapproved media never public, approved
versioned derivatives, short-lived authorised access where needed, no listing, removal revokes delivery and invalidates
caches, claim evidence apart).

## Approval / date

Provider: owner, 2026-11-13 (D-067). Delivery path: proposed 2026-11-14, awaiting the owner.

## Revisit trigger

Image requests large enough that the route's invocations cost more than a Worker would; a share-image or press use
(ticket 63) that needs other sizes; the authorised Cloudflare account becoming available.
