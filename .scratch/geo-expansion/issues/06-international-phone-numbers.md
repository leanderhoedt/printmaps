# 06: International phone numbers

**Wave:** 2 · Europe (needed by every wave after 1) · **Size:** M
**Status:** needs-triage
**Blocked by:** 01 (Country rules)
**Sources:** ADR-0012 §4, §5 · D-042 (public phone with permission) · D-052 (erasure) · FR-026 (owner edits) · FR-036
(imports) · docs/05 (log minimisation)

**What to build:** A phone number an owner proposes, an editor enters or an import carries is read with the place's
country as its default region, stored in E.164, and shown and linked in international form. Erasure recognises a
number however it is written in any covered country, and the error log redacts national formats beyond Belgium's.

**Demo:** Propose `09 123 45 67` for a Ghent shop (stored `+3291234567`, shown `+32 9 123 45 67`, linked
`tel:+3291234567`); `(212) 555-0100` for a New York fixture (`+12125550100`); `06 1234 5678` for a Rome fixture
(`+390612345678`, the 0 kept).

## Boundaries
- **In:** libphonenumber-js, pinned exactly, server-side only, behind one small module; owner proposals, editor forms
  and the import reading numbers through it; `app/shops/[slug]/page.tsx:55` and the cards linking the E.164 form;
  `erased_words` and `erased_pattern` (0026) taking calling code and trunk prefix from a table generated for every
  covered country, NANP and Italy's kept 0 included; `lib/monitoring.ts:42-43` redacting national forms such as
  `(212) 555-0100`, `212-555-0100`, `020 7946 0000`, `06 12 34 56 78`; the owner hint (`messages/en/owner.json:57`)
  asking for the number with its country code.
- **Out:** rewriting numbers already stored (they normalise on their next change, unless the owner asks for a reviewed
  bulk update).

## Owner blockers
- The new dependency (ADR-0012 §5).
- The hint's words (copy).

## Acceptance criteria
- [ ] The three demo numbers are stored, shown and linked as above; a number invalid for its country is refused with a
      message naming the country, in the owner form, the editor form and the import preview.
- [ ] `erased_words` gives the same output as today for a corpus of BE, NL and LU values (so stored hashes still
      match), and the same words for `+1 212 555 0100` and `(212) 555-0100`, and for `+39 06 1234 5678` and
      `06 1234 5678`.
- [ ] The redaction tests cover the national forms above and still leave dates, times and ids alone.
- [ ] The client bundle does not contain the phone library (bundle scan).

## Verification
- Unit tests (parser module, redaction); `pnpm test:integration` (owner dashboard, personal-detail removal, imports);
  `pnpm audit:deps`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
