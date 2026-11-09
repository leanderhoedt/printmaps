# PREPTA owner panel

`owner-panel.md` is the product claim of the owner dashboard's "Free artwork check by PREPTA" panel (ticket 56, FR-031, COPY §9). The panel appears only when both of these hold:

- `NEXT_PUBLIC_PREPTA_URL` holds PREPTA's verified https URL (D-008);
- the owner has approved this text: `approved_by` names who and `approved_on` the day (`YYYY-MM-DD`).

`path` is the panel's destination on that origin: PREPTA's free file checker, `/tools/print-file-checker`, verified on 2026-11-09 (D-055, which quotes what its page says; the text may claim no more). It is approved with the text, and so is the link's label (`messages.owner.prepta.link`, COPY §9).

The wording was approved on 2026-11-09 (D-050); the panel still stays absent until the URL is set at deployment. Change the text only with the owner's approval, and keep it within COPY §9 and §12: never "independent", "sponsored", "partner" or "verified by PREPTA". The panel never appears in search, the map or profiles.
