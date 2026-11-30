import crypto from "crypto";
import { cookies } from "next/headers";
import { query, queryOne, ensureSchema } from "./db";

const COOKIE_NAME = "him_session";
const SESSION_DAYS = 14;

function sessionSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    "him-crm-dev-secret-change-me"
  );
}

function sign(value: string): string {
  const h = crypto.createHmac("sha256", sessionSecret()).update(value).digest("base64url");
  return `${value}.${h}`;
}

function verify(signed: string | undefined): string | null {
  if (!signed) return null;
  const idx = signed.lastIndexOf(".");
  if (idx < 0) return null;
  const value = signed.slice(0, idx);
  const expected = sign(value);
  if (expected.length !== signed.length) return null;
  const ok = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signed));
  return ok ? value : null;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

// One-time bootstrap only. Multi-user accounts now exist (see the Team
// page / createUserAction), so this must NOT keep syncing an arbitrary
// row to OWNER_EMAIL/OWNER_PASSWORD on every login attempt once any user
// exists — with more than one account, "LIMIT 1" is an arbitrary row, and
// overwriting it to match stale env vars would silently lock someone out
// or hijack their account. Real account management owns credentials now;
// env vars only ever seed the very first account on a brand-new database.
export async function ensureBootstrapUser(): Promise<void> {
  await ensureSchema();
  const existing = await queryOne<{ count: string }>("SELECT count(*)::text FROM users");
  if (existing && Number(existing.count) > 0) return;
  const email = process.env.OWNER_EMAIL?.toLowerCase();
  const password = process.env.OWNER_PASSWORD;
  if (!email || !password) return; // nothing to seed yet; login will report no account
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = `${salt}:${hashPassword(password, salt)}`;
  await query("INSERT INTO users (email, password_hash) VALUES ($1, $2)", [email, hash]);
}

export async function verifyLogin(email: string, password: string): Promise<string | null> {
  await ensureBootstrapUser();
  const user = await queryOne<{ id: string; password_hash: string }>(
    "SELECT id, password_hash FROM users WHERE email = $1",
    [email.toLowerCase()]
  );
  if (!user) return null;
  const [salt, hash] = user.password_hash.split(":");
  const candidate = hashPassword(password, salt);
  const ok =
    candidate.length === hash.length &&
    crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(hash));
  return ok ? user.id : null;
}

export async function createSession(userId: string): Promise<void> {
  const expires = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const value = `${userId}:${expires}`;
  const store = await cookies();
  store.set(COOKIE_NAME, sign(value), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    expires: new Date(expires),
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

export async function getSessionUserId(): Promise<string | null> {
  const store = await cookies();
  const raw = store.get(COOKIE_NAME)?.value;
  const value = verify(raw);
  if (!value) return null;
  const [userId, expiresStr] = value.split(":");
  if (!userId || Date.now() > Number(expiresStr)) return null;
  return userId;
}

export async function requireSession(): Promise<string> {
  const userId = await getSessionUserId();
  if (!userId) throw new Error("UNAUTHENTICATED");
  return userId;
}

// For audit/attribution: the logged-in owner's email, fixed and never a
// field the owner can override when filing a request manually.
export async function requireSessionEmail(): Promise<string> {
  const userId = await requireSession();
  const row = await queryOne<{ email: string }>("SELECT email FROM users WHERE id = $1", [userId]);
  return row?.email || "owner";
}

// ---- Account management (multi-user) ----

export async function listUsers(): Promise<{ id: string; email: string; created_at: string }[]> {
  return query<{ id: string; email: string; created_at: string }>(
    "SELECT id, email, created_at FROM users ORDER BY created_at ASC"
  );
}

export async function createUserAccount(email: string, password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = `${salt}:${hashPassword(password, salt)}`;
  const row = await queryOne<{ id: string }>(
    "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id",
    [email.toLowerCase(), hash]
  );
  if (!row) throw new Error("Failed to create account");
  return row.id;
}

export async function deleteUserAccount(userId: string): Promise<void> {
  const countRow = await queryOne<{ count: string }>("SELECT count(*)::text FROM users");
  if (!countRow || Number(countRow.count) <= 1) {
    throw new Error("Can't delete the last remaining account.");
  }
  await query("DELETE FROM users WHERE id = $1", [userId]);
}

export async function setOwnPassword(userId: string, password: string): Promise<void> {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = `${salt}:${hashPassword(password, salt)}`;
  await query("UPDATE users SET password_hash = $1 WHERE id = $2", [hash, userId]);
}
