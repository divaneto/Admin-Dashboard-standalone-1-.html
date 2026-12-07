import { Pool, type QueryResultRow } from "pg";

function connectionString(): string {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.DATABASE_URL_UNPOOLED,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.POSTGRES_URL_NON_POOLING,
  ];
  const found = candidates.find((c) => !!c);
  if (!found) throw new Error("Database not configured");
  return found;
}

let pool: Pool | null = null;

// Neon (production/preview) always requires SSL. A local Postgres — this
// sandbox's dev DB, or the plain `postgres:` service container GitHub
// Actions runs for CI — doesn't speak SSL at all, so forcing it there fails
// with "The server does not support SSL connections".
function needsSsl(url: string): boolean {
  return !/^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)(:|\/)/.test(url);
}

function getPool(): Pool {
  if (!pool) {
    const url = connectionString();
    pool = new Pool({
      connectionString: url,
      ssl: needsSsl(url) ? { rejectUnauthorized: false } : false,
    });
  }
  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const res = await getPool().query<T>(text, params as never[]);
  return res.rows;
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

let migrated = false;

// Runs every *.sql file in migrations/, in filename order (001_, 002_, ...),
// against whichever database the running deployment is configured for —
// there is no separate migration-runner step. `migrated` only guards this
// within one process; a serverless cold start resets it, so each file's
// filename is also recorded in schema_migrations and never re-run once
// applied. That's required, not just tidy: a migration can contain a
// one-time DESTRUCTIVE statement (e.g. dropping a conflicting legacy
// table) that is only safe to run once — re-running it on every cold start
// silently wiped the real employees table repeatedly until this tracking
// was added. Every statement should still be written idempotently
// (CREATE TABLE IF NOT EXISTS, ON CONFLICT DO NOTHING, ...) as a second
// line of defense, but this tracking is the real guarantee.
export async function ensureSchema(): Promise<void> {
  if (migrated) return;
  await getPool().query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  );
  const fs = await import("fs/promises");
  const path = await import("path");
  const dir = path.join(process.cwd(), "migrations");
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const appliedRows = await query<{ filename: string }>("SELECT filename FROM schema_migrations");
  const applied = new Set(appliedRows.map((r) => r.filename));
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await fs.readFile(path.join(dir, file), "utf8");
    await getPool().query(sql);
    await query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
  }
  migrated = true;
}
