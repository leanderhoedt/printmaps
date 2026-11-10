# Import fixtures (ticket 52, TEST-SEAMS S10)

Labelled synthetic rows (`Demo …`, `.example` addresses), never real businesses.

- `valid.csv`: six rows that read without a problem. Row 5 ("Demo Print House 01 BV") may be D01, by website and name;
  row 6's place is by postal code, row 7's by its French name.
- `invalid.csv`: one problem per row: row 2 has no name, 3 a bad website, 4 swapped coordinates, 5 a point outside
  Belgium, 6 a formula cell (`=HYPERLINK(…)`, shown as text, never run), 7 a postal code outside its place.
