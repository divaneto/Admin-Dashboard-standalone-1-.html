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

export async function ensureOwnerUser(): Promise<void> {
  await ensureSchema();
  const email = process.env.OWNER_EMAIL?.toLowerCase();
  const password = process.env.OWNER_PASSWORD;
  if (!email || !password) return; // nothing to seed yet; login will report no account

  // Single-owner app: the OWNER_EMAIL/OWNER_PASSWORD env vars are the source
  // of truth. Sync the one existing row to match them whenever they change,
  // instead of only seeding once on an empty table.
  const existing = await queryOne<{ id: string; email: string; password_hash: string }>(
    "SELECT id, email, password_hash FROM users LIMIT 1"
  );
  if (existing) {
    const [salt, hash] = existing.password_hash.split(":");
    const candidate = hashPassword(password, salt);
    const passwordMatches =
      candidate.length === hash.length && crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(hash));
    if (existing.email === email && passwordMatches) return;
    const newSalt = crypto.randomBytes(16).toString("hex");
    const newHash = `${newSalt}:${hashPassword(password, newSalt)}`;
    await query("UPDATE users SET email=$1, password_hash=$2 WHERE id=$3", [email, newHash, existing.id]);
    return;
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = `${salt}:${hashPassword(password, salt)}`;
  await query("INSERT INTO users (email, password_hash) VALUES ($1, $2)", [email, hash]);
}

export async function verifyLogin(email: string, password: string): Promise<string | null> {
  await ensureOwnerUser();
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
