# Ticket 102: why a profile kept the first of two quick changes, and the fix

Claude, 2026-11-19, on main `85faf609` plus the lane `t102-profile-freshness`. Node 24.14.1, Next.js 16.4.5, the
local Docker stack. Owner's request of 2026-11-19: "Investigate the actual failure mechanism before implementing a fix
… Use instrumented tests that can identify exactly which layer returns a stale version."

## The symptom (full E2E run 1, 2026-11-18 17:01–17:30 UTC)

Three publishing tests failed the same way: the first change showed on the profile, the second, made one or two
seconds after the profile was last viewed, did not: `capability-updates-publishing.spec.ts:105` ("Editor checked"
after an editor's check), `owner-publishing.spec.ts:64` (the owner's confirmation), `report-publishing.spec.ts:136`
(the name put back by a second approved correction). Run 2 on the same tree passed.

## Each layer, checked

| Layer | How it was checked | Result |
|---|---|---|
| Database transaction | The changes are single `select public.<function>(…)` calls in autocommit; the public projections (`public_shops`, `public_shop_capabilities`) are plain views (`information_schema.tables`: `VIEW`) | Committed before the action returns; reads see it. Not the layer |
| Mutation result | The actions call `updateTag` only when the database answers `done`; the status messages in the failing runs ("Checked.", "Approved and applied") are that answer | Not the layer |
| Invalidation | `NEXT_PRIVATE_DEBUG_CACHE=1` on the server: `DefaultCacheHandler: updateTags` and `FileSystemCache: revalidateTag` are logged for every change | Runs every time |
| Server-rendered data (`"use cache"`) | Same log, the profile's next request after a change under a shifted clock: `DefaultCacheHandler: get … found` with an entry `timestamp` before the change (`server-skew-minus.log`, scratch) | **The stale layer** |
| ISR, page and segment caches | The route serves the build's fallback shell for `/shops/[slug]` (`FileSystemCache: get …/shops/[slug]`), never a shell per slug; a link prefetch fetches only the static segments, no profile data | Not the layer |
| HTTP and the browser | The document is `Cache-Control: private, no-cache, no-store`; `page.goto` is a full load | Not the layer |
| Client router | The new spec's client navigation and late-response tests | Correct (Back/Forward below) |
| Concurrent ordering | Each editor form sends the state it saw (`seen`); the database refuses a change whose base moved (`conflict`) | Correct; tested below |
| Link previews and metadata | `generateMetadata`, the link preview and the share images read `getPublishedShop` too | Same layer as the page; fixed with it |

## The mechanism (Next.js 16.4.5, read in `node_modules/next/dist/server/`)

1. `use-cache/use-cache-wrapper.js` stamps an entry with `performance.timeOrigin + performance.now()` (the monotonic
   clock) when it starts computing it.
2. A Server Action's `updateTag` runs `revalidation-utils.js` `revalidateTags`: first each `"use cache"` handler's
   `updateTags` (`lib/cache-handlers/default.js`: `expired = Math.round(performance.timeOrigin + performance.now())`),
   then the incremental cache's `revalidateTag` (`lib/incremental-cache/file-system-cache.js`: `expired = Date.now()`,
   the wall clock). Both write the same module-level map (`lib/incremental-cache/tags-manifest.external.js`); the
   file-system cache writes last.
3. The `"use cache"` handler's `get` asks `areTagsExpired(tags, entry.timestamp)`: `expired <= now && expired >
   entry.timestamp`, with `now` on the monotonic clock. It compares a wall-clock time with monotonic ones.
4. If the wall clock runs **behind** the monotonic clock by d, an entry written less than d before a change is never
   expired by it (served until its own `revalidate`, an hour for `cacheLife("hours")`). If it runs **ahead**, every
   change takes effect only d after it.

## Reproduction

`tests/e2e/clock-skew.cjs`, preloaded with `NODE_OPTIONS=--require`, shifts `Date.now` of the server process by
`CLOCK_SKEW_MS`.

| Code | Shift of `Date.now` | Tests | Result |
|---|---|---|---|
| Before (`"use cache"`) | −30 s | the three of run 1 | 2 failed, 1 passed |
| Before | +30 s | the three of run 1 | 2 failed, 1 passed |
| Before | −3 s | the three of run 1 | 3 failed (owner-publishing:64 and report-publishing:136 as run 1; capability one step earlier, :93) |
| Before | **−1.5 s** | the three of run 1 | **3 failed, at exactly run 1's lines: capability-updates-publishing:105, owner-publishing:64, report-publishing:136** |
| Before | −20 s (the new e2e setup) | the publishing project, 14 tests, one worker | **6 failed**: capability, owner, both personal-detail tests (an erased email address and a person's name stayed on the profile), publishing.spec (precision), unclaim |
| After (live read) | −1.5 s | the three of run 1 | 3 passed |
| After | −20 s | the publishing project with the new spec, 18 tests, one worker | 18 passed, three runs in a row, each from a fresh build |

Logs: `scratchpad` of the session (not kept); the counts above are copied from them.

**Was run 1 a clock shift?** Most likely, not proven. A wall clock about 1.5 s behind the monotonic clock reproduces
run 1 exactly (the same three tests, the same three assertions, and the first change of each still showing). The
natural drift of a Node process on this Mac is small: `clock-drift.mjs` measured −1.1 ms at start and +3.9 ms after
22 minutes. So run 1 needs a correction of the system clock by a second or more during the run. macOS kept no log of
its time daemon for that window, and the machine did not sleep during the run (`pmset -g log`: the last wake was at
16:28 UTC, the run started 17:01 UTC). Whatever the trigger, the fix removes the layer it acted on.

## The fix

`getPublishedShop` reads the published projections on every request, shared within one request by React's `cache`
(page, metadata, link preview, share images). ADR-0007 amendment of 2026-11-19. Why not the alternatives:

- **A custom `"use cache"` handler on one clock** fixes the clock mix, but an erasure would still reach only the
  instance that made it on a host running several: a stale profile with an erased detail for up to an hour.
- **A revision in the cache key** needs a live read of the revision on every request and a trigger-maintained revision
  over five tables (shop, capabilities, memberships, place, marker); the saving over reading the profile is small.
- **Nothing else needed it.** After the change no `"use cache"` entry carries a tag that the app expires at runtime
  (`tests/unit/runtime-cache.test.ts`), so the clock mix can no longer matter to this app.

Cost, 100 sequential requests to `/shops/demo-print-house-01` after 10 warm-up requests, local stack, host load about
2–4:

| | Time to first byte p50 / p95 | Full response p50 / p95 |
|---|---|---|
| Before (`"use cache"`) | 1.7 / 2.3 ms | 8.9 / 11.4 ms |
| After (live read) | 2.0 / 2.7 ms | 10.0 / 12.6 ms |

On a hosted database each of the four queries is a round trip (LAUNCH-CHECKLIST G step 9 times the first search; the
same check applies to a profile).

## What the new tests hold (`tests/e2e/profile-freshness-publishing.spec.ts`, plus personal-detail-publishing)

The publishing project runs on its own server (:3101) with the wall clock 20 s behind, and reads the main e2e server
(:3100) as a second instance. Every check compares the profile with the database's committed state.

- Two quick changes, cold (never rendered) and warm (rendered on both servers): the second shows on both servers.
- A direct load, a client navigation (the admin page's link), a reload: the latest.
- **Back and Forward:** after a change made in another tab, Forward re-shows the profile as this tab last saw it
  (observed: the earlier state, "city"); a reload shows the change. That is the App Router's history (a page the
  visitor already had, nothing newer); the test allows only that earlier state or the committed one.
- Overlapping changes to one field, the first request held back until the second is done: the database refuses the
  first ("Someone changed this listing a moment ago"), the second's value shows on both servers.
- Two fields at the same moment (a precision change and an editor's check): both apply and show.
- A late, older answer: a client navigation's answer rendered before a change and delivered after a newer navigation
  changes nothing on the page.
- A suppression holds through a change made while suppressed (404 on both servers); the restore shows that change.
- An erased email address stays off both servers through a later change to the listing.

## Upstream report (text for the owner to file, or not; Claude has not posted it)

> **`"use cache"` default handler compares tag expirations written with `Date.now()` against monotonic timestamps**
>
> Next.js 16.4.5. In a Server Action, `updateTag(tag)` runs `revalidateTags`, which calls the default `"use cache"`
> handler's `updateTags` (`expired = performance.timeOrigin + performance.now()`) and then `FileSystemCache.revalidateTag`
> (`expired = Date.now()`). Both write the shared `tagsManifest`, the file-system cache last. The default handler's
> `get` then checks `areTagsExpired(entry.tags, entry.timestamp)` with `entry.timestamp` and `now` from
> `performance.timeOrigin + performance.now()`. When a process's wall clock falls behind its monotonic clock by d (a
> clock correction), entries created less than d before `updateTag` are never invalidated; when it runs ahead, every
> invalidation is delayed by d. Reproduce: preload `Date.now = () => realNow() - 2000` into `next start`, cache a
> function with `cacheTag("t")`, render it, call `updateTag("t")` in an action within 2 s, render again: the old entry is
> served. Expected: one clock for entries and expirations (or separate manifests per cache).
