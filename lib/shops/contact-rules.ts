// A listing's public phone and email as the database accepts them (propose_owner_edit, 0018): the owner edit form
// (lib/owners.ts) and the CSV import (lib/imports) check the same rules before it does.
export const PHONE = /^\+?[0-9][0-9 ()./-]{5,28}[0-9]$/
export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s.]+$/
