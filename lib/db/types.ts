// The database enums the app uses (ticket 82, ADR-0008), written by hand and checked against the schema by
// tests/integration/db-types.test.ts, so a migration that changes an enum fails a test instead of drifting.
export const ENUMS = {
  source_type: ["osm", "shop_website", "self_report", "manual", "other"],
  taxonomy_kind: ["process", "product", "finishing", "client_type"],
  location_precision: ["exact", "city", "hidden"],
  listing_status: ["draft", "pending", "published", "suppressed", "archived"],
  claim_status: ["unclaimed", "approved"],
  provision: ["in_house", "outsourced", "unknown"],
  evidence_level: ["imported", "owner_declared", "editor_verified"],
  app_role: ["editor", "admin"],
  submission_status: ["pending", "approved", "rejected"],
  claim_role: ["owner", "manager", "employee", "other"],
  claim_request_status: ["pending", "approved", "rejected"],
  report_kind: ["correction", "report_problem", "removal_privacy"],
  report_field: [
    "name",
    "website",
    "postal_code",
    "description",
    "capability",
    "other",
    "public_email",
    "public_phone",
  ],
  report_status: ["pending", "approved", "rejected"],
  media_kind: ["logo", "photo"],
  media_status: ["pending", "approved", "rejected"],
  // Geo-expansion ticket 01 (migration 0049): a country's rules and its publication authorization.
  postal_check: ["place", "review", "format", "none"],
  publication: ["closed", "test", "public"],
  distance_unit: ["km", "mi"],
} as const

export type Enum<K extends keyof typeof ENUMS> = (typeof ENUMS)[K][number]
