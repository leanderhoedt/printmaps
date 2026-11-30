# 06: International phone numbers

**Wave:** 0 · International foundation · **Size:** M
**Status:** in-progress (lane `geo-06-phone-numbers`, not landed; `/code-review` not run yet)
**Blocked by:** 01 (Country rules)
**Sources:** ADR-0012 §7 · D-084 §7 · D-042 (public phone with permission) · D-052 (erasure) · FR-026 (owner edits) ·
FR-036 (imports) · docs/05 (log minimisation)

**What to build:** A phone number an owner proposes, an editor enters or an import carries is parsed with the place's
country as the default region (a valid international number is accepted as such), stored in E.164 and displayed in
international format. A valid format never proves the number belongs to the shop, and D-042's permission rules are
unchanged. Erasure keeps matching every number erased before, however it is written, and the error log redacts national
formats beyond Belgium's.

**Demo:** Propose `09 223 45 67` for a Ghent shop (stored `+3292234567`, shown `+32 9 223 45 67`, linked
`tel:+3292234567`); `(212) 555-0100` for a New York fixture; `06 1234 5678` for a Rome fixture (`+390612345678`, the 0
kept); `020 7946 0000` and `+44 20 7946 0000` for a London fixture (both `+442079460000`). `09 123 45 67`, in no
allocated Belgian range, is refused. Then erase the Ghent number and try to bring it back as `+32 (0)9 223 45 67`: an
owner's proposal and an import are refused; a visitor's correction is received, then refused when an editor approves
it. (Test fixtures, never a shop's: the UK and US numbers are Ofcom's drama range and NANP's fictional 555-01xx, the
others numbers in allocated ranges, in labelled local fixtures only.) Erasure matching: D-086.

## Boundaries
- **In:** libphonenumber-js pinned to a reviewed version, server-side only, behind one small module; owner proposals,
  editor forms and the import reading numbers through it; the profile and cards linking the E.164 form
  (`app/shops/[slug]/page.tsx:55`); erasure matching designed before any stored value changes: a candidate value is
  compared in both its legacy form (`erased_words`, 0026) and its new form against the stored hashes, new erasures
  record both, and calling codes and trunk prefixes come from `countries`; `lib/monitoring.ts:42-43` redacting national
  forms; the owner hint (`messages/en/owner.json:57`) asking for the number with its country code.
- **Out:** rewriting stored numbers in bulk (only after the matching above is proven, and with the owner's approval).

## Acceptance criteria
- [x] Regression cases pass: existing BE, NL and LU formats (unchanged results); NANP (`(212) 555-0100`,
      `212-555-0100`, `+1 212 555 0100`); Italy's kept leading 0; UK national and international forms.
- [x] Every number erased before this change is still found in each alternate formatting (corpus test over the fixture
      erasures), and `erased_words` gives byte-identical output for BE, NL and LU values.
- [x] No erased detail returns through an import, a correction or an owner proposal (integration tests).
- [x] A number invalid for its country is refused with a message naming the country, in the owner form and the import
      preview; a valid number is never labelled as verified.
- N/A The editor form: no editor phone input exists (editors decide owner proposals, stored in E.164, and imports).
- [x] Log redaction covers the national forms above and leaves dates, times and ids alone.
- [x] The client bundle does not contain the phone library (bundle scan).

## Verification
- Unit tests (parser module, redaction); `pnpm test:integration` (owner dashboard, personal-detail removal, imports,
  reports); `pnpm audit:deps`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** moved to Wave 0 and updated for D-084 §7 (dependency approved; erasure compatibility designed first;
  the owner's regression list).
- **2026-11-30 (Claude, lane `geo-06-phone-numbers`, not landed; `/code-review` not run yet):** implemented test-first.
  - **Library:** `libphonenumber-js` 1.13.16 (MIT, no dependencies, published 2026-11-10; 1.13.17 is newer than two
    weeks), exact in `package.json` and the lockfile. (`min` metadata at first; the review moved it to `max`, below.)
    Behind `lib/shops/phone.ts` (`server-only`): `toE164(text, country)` (strict: the whole text is the number; an
    extension is refused, never cut off; a region without rules reads international numbers only) and
    `phoneDisplay(stored, country)` (international format, `tel:` E.164; null for a stored value that is not valid).
  - **Owner form:** `owner_shops` returns the listing's country (0053 with its name; 0054 the code only, see below;
    `owner_editor` reads `shops.place_id`, `places (id, country)`). `proposeEdit` reads the number there and
    stores E.164; `proposalError` names the country (`messages/en/owner.json` `errors.public_phone`: "Enter a number
    that's valid in {country}, or the full number with its country code, like +32 9 123 45 67."). The dashboard shows
    the current and waiting number in international format.
  - **Editor form:** none takes a phone number today: editors decide owner proposals (stored E.164 already) and
    imports. Nothing to change; a future editor phone field should call `toE164`.
  - **Import:** `lib/imports/rows.ts` reads the phone in the row's place's country; the problem names it
    (`admin.json` `problems.phone`). A row without a resolved place is refused for the place first. Phones are still
    not imported (D-064); `checkInput` sends the cell as written, and `is_erased` compares it in every form.
  - **Profile:** `app/shops/[slug]/page.tsx` shows a valid number in international format linked to E.164, and keeps
    the digits-only link for a stored value that is not valid (the demo fixtures' `+32 000 00 00 01`); JSON-LD
    `telephone` in international format. No results card shows a phone. (The review dropped the digits-only link, below.)
  - **Erasure (0053):** `erased_words` unchanged. `phone_words` gives a value's words with each number of 8+ digits in
    its international form (`+`/`00` marks international, `(0)` dropped; other digits read in the listing's country;
    calling codes and trunk prefixes from `countries`) or, `domestic`, the listing's own numbers without their calling
    code. `erased_forms` = legacy, international, national; `is_erased` compares each against the hashes and
    `erase_detail` (0027's, otherwise unchanged) records each. The national form is what finds Luxembourg numbers
    hashed before without their calling code (`621 123 456` vs `+352 621 123 456`, refused before this ticket) and
    short numbers. `erased_patterns` (0026's pattern or the international form, prefix optional) scrubs and checks
    reasons, so `(212) 555-0100` leaves a description when `+12125550100` is erased. No stored value is rewritten.
  - **Redaction:** `lib/monitoring.ts` adds NL, LU, NANP, Italian and UK national forms; dates, times, durations,
    run ids, UUIDs and versions stay.
  - **Evidence per criterion:** regression cases: `tests/unit/phone.test.ts` (32 cases),
    `tests/integration/phone-numbers.test.ts` "is stored in E.164". Earlier erasures and byte-identical
    `erased_words`: `phone-numbers.test.ts` "erased_words … byte-identical" (literals recorded from 0026 before the
    migration) and "finds every number erased before this change" (legacy-hashed BE, NL, LU fixtures; LU failed before
    0053). No return through owner, correction, import: `phone-numbers.test.ts` "finds a number erased now …" (US, IT,
    GB, with scrubbing) and "never brings an erased Ghent number back …" (owner proposal, visitor correction refused at
    approval, import preview); the existing `personal-detail.test.ts`, `privacy-lock.test.ts`, `import-preview.test.ts`
    pass unchanged. Refusal naming the country: `phone-numbers.test.ts` "is refused …", `tests/unit/import-rows.test.ts`
    "reads a phone number in its place's country", `tests/e2e/owner-publishing.spec.ts` (owner form message; profile
    link `tel:+3291234567` shown `+32 9 123 45 67`; the Contact section never says "verified"). Redaction:
    `tests/unit/monitoring.test.ts`. Bundle scan: `tests/e2e/shop-profile.spec.ts` "keeps the phone library on the
    server" (marker `country_calling_codes` in `.next/server`, in no `.next/static` file).
  - **Commands (exit codes):** `pnpm check` 0 (66 files, 617 unit tests); `pnpm test:db` 0 (118); `pnpm test:integration`
    1, only `claim-documents` (ClamAV unhealthy, known), 545 passed; `pnpm test:e2e` shop-profile, profile, dashboard,
    imports (1440x900-light, 390x844-light) and owner-publishing, imports-publishing (publishing, `--no-deps`) 0
    (42 passed, 8 skipped by `once`/width rules); `pnpm build` 0; `pnpm budget` 0 (no route over); `pnpm audit:deps` 0
    (one moderate `minimatch` advisory, not this lane's).
  - **Docs:** `docs/ROLES.md` (owner_editor's new reads), `docs/operations/RETENTION.md` (one hash per form).
  - **Not done / for the owner:** stored numbers are not rewritten (Out); the admin claim page still shows the stored
    callback number as stored.
- **2026-11-30 (Claude, same lane, two-axis review fixes; not landed):**
  - **Full metadata:** `lib/shops/phone.ts` reads with `libphonenumber-js/max`: `min` only checks length, so it took
    unallocated numbers. `tests/unit/phone.test.ts` shows `max` refusing BE `09 123 45 67`, `02 000 00 00`,
    `0400 00 00 00`, `0800 00 000`, NL `06 00000000` and LU `20 00 00`. Fixtures moved to allocated-range numbers
    (`09 223 45 67`, `+32 9 233 45 67`, `+32 9 265 00 00`, `+32 3 222 00 09`), labelled; Ofcom's 01632 960xxx is
    invalid in `max`, so the UK keeps 020 7946 0xxx; NANP 555-01xx is valid. The demo shops' `+32 000 00 00 01` is in
    no range: the profile shows it as text, unlinked (`tests/e2e/profile.spec.ts`).
  - **Short national numbers (D-086, `db/migrations/0054_phone_short_numbers.sql`):** the national form drops the
    calling code only for 8 national digits or more; a value written as one number is also compared exactly, at any
    length; text is scrubbed of a short number only with its calling code or trunk prefix. Erasing LU `+352 20 00 00`
    neither refuses nor scrubs "runs up to 200 000" or "20:00:00", and `20 00 00` as a whole value is still refused;
    `621 123 456` (the LU bug) is still caught (`tests/integration/phone-numbers.test.ts`). The three recorded forms
    are D-086 in `docs/DECISIONS.md`, Claude's implementation decision within ADR-0012 §7.
  - **Least privilege:** `owner_shops` returns the country code only; the name comes from `Intl.DisplayNames`;
    `owner_editor` no longer reads `countries` (pgTAP allowlist, `docs/ROLES.md`).
  - **Redaction:** no longer touches `30 11 2026`, `rows 10 20 30` or `12 345 678`; adds `0471123456`, `0612345678`;
    run ids stay (`tests/unit/monitoring.test.ts`).
  - **Display:** staff pages (`app/admin/reports/[id]`, `app/admin/claims/[id]`) and the owner dashboard show numbers
    through `phoneText` (international format; a stored national value without the listing's country stays as stored
    on the staff pages, which have no country). The profile uses `phone.ts` only.
  - **Smells:** one `ownerShop` read per proposal (passed to `proposeEdit`); one `fieldError` formatter; `proposalError`
    requires the listing; its comment says what the database checks again.
  - **Commands (exit codes):** `pnpm check` 0 (625 unit tests); `pnpm test:db` 0; `pnpm test:integration` 1, only
    `claim-documents` (ClamAV, known), 546 passed; `pnpm test:e2e` shop-profile, profile, dashboard, imports, admin,
    claims at 1440x900-light and 390x844-light 0 (47 passed, 15 skipped); the publishing specs (owner, imports,
    personal-detail, claim-decisions, report, removal; `--no-deps`) 1 once, report-publishing comparing the profile while
    its map still loaded, then 0 alone; `pnpm build` 0; `pnpm budget` 0.
