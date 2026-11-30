// A listing's public email as the database accepts it (propose_owner_edit, 0018): the owner edit form (lib/owners.ts)
// and the CSV import (lib/imports) check the same rule before it does. A phone number is read by lib/shops/phone.ts.
export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s.]+$/
