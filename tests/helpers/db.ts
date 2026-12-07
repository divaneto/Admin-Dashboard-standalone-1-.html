// Direct Postgres access for integration tests — separate from lib/db.ts's
// own pool so tests can reset state regardless of what lib/db.ts has
// cached. Always targets process.env.DATABASE_URL, which tests/setup/
// testEnv.ts pins to the local disposable test database.
import { Pool } from "pg";

let pool: Pool | null = null;

export function getTestPool(): Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url || !/127\.0\.0\.1|localhost/.test(url)) {
      // Hard safety net: refuse to run DB-touching tests against anything
      // that doesn't look like a local database. This suite must never be
      // able to mutate a real Neon production/preview database.
      throw new Error(
        `Refusing to run integration tests against non-local DATABASE_URL: ${url}`
      );
    }
    pool = new Pool({ connectionString: url });
  }
  return pool;
}

const TABLES = [
  "audit_events",
  "project_requests",
  "project_share_links",
  "communications",
  "site_photos",
  "documents",
  "tasks",
  "stage_payments",
  "variations",
  "quotations",
  "enquiries",
  "timesheet_entries",
  "project_contacts",
  "project_suppliers",
  "project_employees",
  "projects",
  "contacts",
  "suppliers_trades",
  "employees",
  "users",
];

/** Wipes every operational table so each test (or test file) starts clean. */
export async function resetDatabase(): Promise<void> {
  const p = getTestPool();
  await p.query(`TRUNCATE TABLE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`);
}

export async function closeTestPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
