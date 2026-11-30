// Shared test environment defaults for the Vitest suite (unit + integration).
//
// IMPORTANT: this points at a disposable, LOCAL Postgres database only.
// It must never be pointed at the real Neon production/preview databases.
// See tests/README.md for how this database was provisioned in the dev
// sandbox; in CI, set TEST_DATABASE_URL to point at an equally disposable
// database instead of relying on this default.
const DEFAULT_TEST_DATABASE_URL =
  "postgres://him_test:him_test_pw@127.0.0.1:5432/him_crm_test";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || DEFAULT_TEST_DATABASE_URL;
// Make sure lib/db.ts can never accidentally fall back to a real Neon/Vercel
// connection string if one happens to be present in the ambient environment.
delete process.env.DATABASE_URL_UNPOOLED;
delete process.env.POSTGRES_URL;
delete process.env.POSTGRES_PRISMA_URL;
delete process.env.POSTGRES_URL_NON_POOLING;

process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-session-secret";
process.env.OWNER_EMAIL = process.env.OWNER_EMAIL || "owner@test.local";
process.env.OWNER_PASSWORD = process.env.OWNER_PASSWORD || "owner-test-password-1";

// Never let a real Vercel Blob token leak into the test run — any attempt to
// upload would then throw cleanly instead of silently talking to a real store.
delete process.env.BLOB_READ_WRITE_TOKEN;
