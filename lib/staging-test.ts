// The synthetic staging test data (STAGING-CONFIG §7, owner 2026-11-28, D-082): `db/staging-test.sql`, loaded only by
// `pnpm db:seed --staging-test-on <host>`. No imports: the scripts load this file directly.

/** The source every staging test place cites. */
export const STAGING_TEST_SOURCE = "e0000000-0000-4000-8000-000000000001"

/** Every staging test term's id starts with this. content/taxonomy may never use it. */
export const STAGING_TEST_TERM_PREFIX = "staging_test_"

export const isStagingTestTerm = (id: string) => id.startsWith(STAGING_TEST_TERM_PREFIX)
