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

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: connectionString(), ssl: { rejectUnauthorized: false } });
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

export async function ensureSchema(): Promise<void> {
  if (migrated) return;
  const fs = await import("fs/promises");
  const path = await import("path");
  const sql = await fs.readFile(path.join(process.cwd(), "migrations", "001_init.sql"), "utf8");
  await getPool().query(sql);
  migrated = true;
}
