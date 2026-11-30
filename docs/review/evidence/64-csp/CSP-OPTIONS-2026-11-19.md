# N-1: the script policy, compared (2026-11-19)

Owner's request of 2026-11-19: "Compare: Existing CSP. Nonce-based CSP. Suitable hash-based or other narrowly scoped
approaches … Static prerendering implications. Performance and hosting impact. Actual inline-script exposure … do not
accept broad unsafe inline execution without a concrete and bounded justification."

## What runs inline today

| Inline script | Content | Hashable at build time? |
|---|---|---|
| Next.js bootstrap and the streamed React payload (`self.__next_f.push(…)`) | The page's data, different for every page and, for the dynamic parts, every request | No: the content is not known at build time |
| The link-preview structured data (`<script type="application/ld+json">`, profile, place and capability pages) | JSON, `<` escaped (`lib/shops/json-ld.ts`) | Not executed: a data block is not a script, so `script-src` does not apply |

Where injected markup could come from: the code has **no** `innerHTML`, `outerHTML`, `insertAdjacentHTML`,
`document.write`, `eval` or `new Function`; the only `dangerouslySetInnerHTML` are the three JSON-LD blocks above; the
map's popups and announcements set `textContent` (`components/discovery/atlas-map.tsx`); React escapes every other
value; owner and visitor text is never rendered as HTML (`report-publishing.spec.ts` checks that a marked-up
correction stays text).

## The options

| Option | Blocks an injected inline `<script>` | Blocks an injected event handler (`<img onerror=…>`) | Prerendering | Cost |
|---|---|---|---|---|
| **A. Today:** `script-src 'self' 'unsafe-inline'` + Turnstile | No | No | Kept (31 routes have a static shell, 2 are fully static) | None |
| **B. A + `script-src-attr 'none'`** | No | **Yes** (CSP Level 3: event-handler attributes are governed by `script-src-attr`; React never writes them) | Kept | None measurable; browsers without `script-src-attr` (Safari before 15.4) fall back to A |
| **C. Nonces** (`'nonce-…' 'strict-dynamic'`, set by Proxy) | Yes | Yes | **Lost**: the Next.js guide, "Partial Prerendering (PPR) is incompatible with nonce-based CSP"; every page renders per request | Every request renders the whole page: no static shell streams first (the profile's first byte is 2.0 ms locally today because the shell is cached); more server CPU on a host billed by CPU time; the 2 fully static routes lose their cache |
| **D. Hashes of inline scripts** | Only for fixed scripts | - | - | Not possible: Next.js's inline scripts carry each page's data |
| **E. SRI** (`experimental.sri`) | No: hashes script files only; tried, the page does not hydrate without `'unsafe-inline'` (`SRI-EXPERIMENT.md`) | - | Kept | - |

## Recommendation

**B, now** (implemented on lane `n1-csp-script-attr`): it closes the commonest injection shape, an attribute handler,
with no loss. **Not C**: it would give up Partial Prerendering, an architecture change (ADR-0007), to stop a class of
attack that needs an HTML-injection bug the code has no sink for. Revisit when Next.js supports nonces with Partial
Prerendering.

**Residual risk for the owner to accept (R-CSP, narrowed):** if a future change introduced an HTML-injection bug (raw
HTML from data), an injected inline `<script>` element would run; an injected event-handler attribute would not (in
browsers with `script-src-attr`). Bounded by: no raw-HTML sink in the code today; `default-src 'self'`,
`object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `connect-src` limited to the
map's origins and `img-src` to the atlas itself (an injected script could not fetch from or load images from
another origin, though it could still navigate the page away); the e2e suite fails on any
policy violation on any page. Kept watch: a new `dangerouslySetInnerHTML` or HTML sink needs a review (it is listed
here).
