# 06: International phone numbers

**Wave:** 0 · International foundation · **Size:** M
**Status:** needs-triage
**Blocked by:** 01 (Country rules)
**Sources:** ADR-0012 §7 · D-084 §7 · D-042 (public phone with permission) · D-052 (erasure) · FR-026 (owner edits) ·
FR-036 (imports) · docs/05 (log minimisation)

**What to build:** A phone number an owner proposes, an editor enters or an import carries is parsed with the place's
country as the default region (a valid international number is accepted as such), stored in E.164 and displayed in
international format. A valid format never proves the number belongs to the shop, and D-042's permission rules are
unchanged. Erasure keeps matching every number erased before, however it is written, and the error log redacts national
formats beyond Belgium's.

**Demo:** Propose `09 123 45 67` for a Ghent shop (stored `+3291234567`, shown `+32 9 123 45 67`, linked
`tel:+3291234567`); `(212) 555-0100` for a New York fixture; `06 1234 5678` for a Rome fixture (`+390612345678`, the 0
kept); `020 7946 0000` and `+44 20 7946 0000` for a London fixture (both `+442079460000`). Then erase a Ghent number and
try to bring it back as `+32 (0)9 123 45 67` through a correction and an import: refused both times.

## Boundaries
- **In:** libphonenumber-js pinned to a reviewed version, server-side only, behind one small module; owner proposals,
  editor forms and the import reading numbers through it; the profile and cards linking the E.164 form
  (`app/shops/[slug]/page.tsx:55`); erasure matching designed before any stored value changes: a candidate value is
  compared in both its legacy form (`erased_words`, 0026) and its new form against the stored hashes, new erasures
  record both, and calling codes and trunk prefixes come from `countries`; `lib/monitoring.ts:42-43` redacting national
  forms; the owner hint (`messages/en/owner.json:57`) asking for the number with its country code.
- **Out:** rewriting stored numbers in bulk (only after the matching above is proven, and with the owner's approval).

## Acceptance criteria
- [ ] Regression cases pass: existing BE, NL and LU formats (unchanged results); NANP (`(212) 555-0100`,
      `212-555-0100`, `+1 212 555 0100`); Italy's kept leading 0; UK national and international forms.
- [ ] Every number erased before this change is still found in each alternate formatting (corpus test over the fixture
      erasures), and `erased_words` gives byte-identical output for BE, NL and LU values.
- [ ] No erased detail returns through an import, a correction or an owner proposal (integration tests).
- [ ] A number invalid for its country is refused with a message naming the country, in the owner form, the editor form
      and the import preview; a valid number is never labelled as verified.
- [ ] Log redaction covers the national forms above and leaves dates, times and ids alone.
- [ ] The client bundle does not contain the phone library (bundle scan).

## Verification
- Unit tests (parser module, redaction); `pnpm test:integration` (owner dashboard, personal-detail removal, imports,
  reports); `pnpm audit:deps`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** moved to Wave 0 and updated for D-084 §7 (dependency approved; erasure compatibility designed first;
  the owner's regression list).
