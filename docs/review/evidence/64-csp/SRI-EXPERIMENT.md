# Ticket 64: can Subresource Integrity replace `'unsafe-inline'`? (2026-11-18)

The Next.js guide (`node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`, "Subresource Integrity
(Experimental)") offers SRI as a way to keep static generation with a strict policy. Tried on this app, Next.js 16.4.5,
Google Chrome 157, local stack:

1. `next.config.ts` changed for the run only: `experimental.sri: { algorithm: "sha256" }`, and
   `script-src 'self' https://challenges.cloudflare.com` (no `'unsafe-inline'`). Restored right after the build.
2. `next build` (exit 0), `next start -p 3200`, then `node docs/review/evidence/64-csp/sri-probe.mjs`: loads `/` and
   `/explore?place=ghent` in Chrome and counts `securitypolicyviolation` events, script files with an `integrity`
   attribute, and inline scripts.

Result (both pages the same):

| Page | Script files with `integrity` | Inline scripts | Violations | Map ready |
|---|---|---|---|---|
| `/` | 6 of 16 | 5 | 5 (`script-src-elem inline`) | no |
| `/explore?place=ghent` | 6 of 16 | 5 | 5 (`script-src-elem inline`) | no |

The inline scripts are Next.js's bootstrap and streamed data (`self.__next_f.push`). SRI hashes script files only, so
they are blocked and the page does not hydrate. Without nonces (which need dynamic rendering of every page, giving up
Partial Prerendering), `'unsafe-inline'` stays. Recorded as R-CSP in `docs/review/SECURITY-VERIFICATION-2026-11-15.md`
and D-077.
