# Place intros (ticket 40, ADR-0004)

One file per place, `content/places/<country>/<slug>.md`: a short frontmatter, then the intro in plain sentences.

```
---
approved_by: <name of the approver>
approved_on: <YYYY-MM-DD>
---
The intro.
```

A place page is indexable and listed in the sitemap only when its intro is approved (both fields filled) and the place has at least 3 published shops. Until then the page is noindex. In demo mode an unapproved intro shows, labelled as a draft, and otherwise it does not show. This extends D-035, which says the same of taxonomy drafts, to place intros. Only the owner approves copy. `ghent.md` is Claude's draft, waiting for that approval.
