// Runs once before the whole Playwright run. Resets the LOCAL, disposable
// test Postgres database to a known state (see tests/README.md). This must
// never point at the real Neon production/preview databases.
import { Pool } from "pg";
import fs from "fs/promises";
import path from "path";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL || "postgres://him_test:him_test_pw@127.0.0.1:5432/him_crm_test";

function assertLocal(url: string): void {
  if (!/127\.0\.0\.1|localhost/.test(url)) {
    throw new Error(`Refusing to run e2e tests against non-local TEST_DATABASE_URL: ${url}`);
  }
}

async function runMigrations(pool: Pool): Promise<void> {
  const dir = path.join(__dirname, "..", "..", "migrations");
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    const sql = await fs.readFile(path.join(dir, file), "utf8");
    await pool.query(sql);
  }
}

export default async function globalSetup(): Promise<void> {
  assertLocal(TEST_DATABASE_URL);
  const pool = new Pool({ connectionString: TEST_DATABASE_URL });
  try {
    // Make sure the schema exists, then wipe every table so this run starts
    // from a clean, deterministic slate regardless of what a previous local
    // run (or the app's own cold-start seed insert) left behind.
    await runMigrations(pool);
    await pool.query(`TRUNCATE TABLE
      audit_events, project_requests, project_share_links, communications, site_photos,
      documents, tasks, stage_payments, variations, quotations, enquiries,
      project_contacts, project_suppliers, projects, contacts, suppliers_trades,
      users, templates, company_branding
      RESTART IDENTITY CASCADE`);
    // Re-run the migrations so the idempotent seed inserts (templates,
    // company_branding, the "Adrian" demo project) repopulate from empty —
    // matching a genuine fresh cold start — then drop the demo project so
    // e2e assertions aren't tripped up by pre-existing rows. This project is
    // part of the schema's own seed data, not real customer data, and this
    // is our disposable local test database, never production or preview.
    await runMigrations(pool);
    await pool.query("DELETE FROM projects WHERE project_name = 'Adrian'");
    // Users table is intentionally left empty: the app seeds the very
    // first account from OWNER_EMAIL/OWNER_PASSWORD (set via this config's
    // webServer.env) on the first login attempt, which the auth e2e spec
    // exercises.
  } finally {
    await pool.end();
  }
}
