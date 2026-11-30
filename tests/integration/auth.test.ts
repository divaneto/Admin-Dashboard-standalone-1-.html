import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { ensureSchema, queryOne } from "@/lib/db";
import { resetDatabase, closeTestPool } from "../helpers/db";
import { resetCookieJar, cookieJar } from "../setup/nextMocks";
import {
  verifyLogin,
  createSession,
  destroySession,
  getSessionUserId,
  requireSession,
  requireSessionEmail,
  listUsers,
  createUserAccount,
  deleteUserAccount,
  setOwnPassword,
} from "@/lib/auth";

describe("lib/auth", () => {
  beforeAll(async () => {
    await ensureSchema();
  });

  beforeEach(async () => {
    await resetDatabase();
    resetCookieJar();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  describe("bootstrap + password verification", () => {
    it("seeds the first account from OWNER_EMAIL/OWNER_PASSWORD on first login attempt", async () => {
      const userId = await verifyLogin(process.env.OWNER_EMAIL!, process.env.OWNER_PASSWORD!);
      expect(userId).toBeTruthy();
      const users = await listUsers();
      expect(users).toHaveLength(1);
      expect(users[0].email).toBe(process.env.OWNER_EMAIL);
    });

    it("rejects a wrong password", async () => {
      await verifyLogin(process.env.OWNER_EMAIL!, process.env.OWNER_PASSWORD!); // bootstrap
      const userId = await verifyLogin(process.env.OWNER_EMAIL!, "totally-wrong-password");
      expect(userId).toBeNull();
    });

    it("rejects an unknown email", async () => {
      const userId = await verifyLogin("nobody@nowhere.test", "whatever");
      expect(userId).toBeNull();
    });

    it("hashes passwords with a per-user salt (two accounts, same password, different hashes)", async () => {
      await verifyLogin(process.env.OWNER_EMAIL!, process.env.OWNER_PASSWORD!); // bootstrap
      await createUserAccount("second@test.local", "same-password-123");
      await createUserAccount("third@test.local", "same-password-123");
      const rows = await queryOne<{ count: string }>(
        "SELECT count(DISTINCT password_hash)::text AS count FROM users WHERE email IN ('second@test.local','third@test.local')"
      );
      expect(Number(rows?.count)).toBe(2);
    });

    it("does NOT re-sync an arbitrary row to OWNER_EMAIL/OWNER_PASSWORD once any user exists", async () => {
      await verifyLogin(process.env.OWNER_EMAIL!, process.env.OWNER_PASSWORD!); // bootstrap -> 1 user
      await createUserAccount("second@test.local", "second-pw-123");
      // A second login attempt (e.g. someone retrying) must not touch existing accounts.
      await verifyLogin(process.env.OWNER_EMAIL!, process.env.OWNER_PASSWORD!);
      const users = await listUsers();
      expect(users).toHaveLength(2);
      // The second account's password must still work.
      const stillWorks = await verifyLogin("second@test.local", "second-pw-123");
      expect(stillWorks).toBeTruthy();
    });
  });

  describe("session cookie roundtrip", () => {
    it("createSession -> getSessionUserId recovers the same user id", async () => {
      const userId = await verifyLogin(process.env.OWNER_EMAIL!, process.env.OWNER_PASSWORD!);
      await createSession(userId!);
      expect(cookieJar.has("him_session")).toBe(true);
      const recovered = await getSessionUserId();
      expect(recovered).toBe(userId);
    });

    it("getSessionUserId returns null with no cookie set", async () => {
      expect(await getSessionUserId()).toBeNull();
    });

    it("getSessionUserId rejects a tampered cookie value", async () => {
      const userId = await verifyLogin(process.env.OWNER_EMAIL!, process.env.OWNER_PASSWORD!);
      await createSession(userId!);
      const tampered = cookieJar.get("him_session")!;
      cookieJar.set("him_session", { value: tampered.value.slice(0, -1) + (tampered.value.slice(-1) === "a" ? "b" : "a") });
      expect(await getSessionUserId()).toBeNull();
    });

    it("destroySession logs the session out", async () => {
      const userId = await verifyLogin(process.env.OWNER_EMAIL!, process.env.OWNER_PASSWORD!);
      await createSession(userId!);
      await destroySession();
      expect(await getSessionUserId()).toBeNull();
    });

    it("requireSession throws when unauthenticated", async () => {
      await expect(requireSession()).rejects.toThrow("UNAUTHENTICATED");
    });

    it("requireSessionEmail returns the logged-in user's own email", async () => {
      await createUserAccount("someone@test.local", "password123");
      const row = await queryOne<{ id: string }>("SELECT id FROM users WHERE email = 'someone@test.local'");
      await createSession(row!.id);
      expect(await requireSessionEmail()).toBe("someone@test.local");
    });
  });

  describe("account management (multi-user)", () => {
    it("creates additional accounts and lists them in creation order", async () => {
      await createUserAccount("a@test.local", "password123");
      await createUserAccount("b@test.local", "password123");
      const users = await listUsers();
      expect(users.map((u) => u.email)).toEqual(["a@test.local", "b@test.local"]);
    });

    it("lowercases emails on create and login", async () => {
      await createUserAccount("Mixed@Test.Local", "password123");
      expect(await verifyLogin("mixed@test.local", "password123")).toBeTruthy();
      expect(await verifyLogin("MIXED@TEST.LOCAL", "password123")).toBeTruthy();
    });

    it("deletes a non-last account", async () => {
      const id1 = await createUserAccount("a@test.local", "password123");
      await createUserAccount("b@test.local", "password123");
      await deleteUserAccount(id1);
      const users = await listUsers();
      expect(users.map((u) => u.email)).toEqual(["b@test.local"]);
    });

    it("refuses to delete the last remaining account", async () => {
      const id1 = await createUserAccount("solo@test.local", "password123");
      await expect(deleteUserAccount(id1)).rejects.toThrow(/last remaining account/i);
      const users = await listUsers();
      expect(users).toHaveLength(1);
    });

    it("setOwnPassword changes the password and invalidates the old one", async () => {
      const id = await createUserAccount("changeme@test.local", "old-password-1");
      await setOwnPassword(id, "new-password-2");
      expect(await verifyLogin("changeme@test.local", "old-password-1")).toBeNull();
      expect(await verifyLogin("changeme@test.local", "new-password-2")).toBeTruthy();
    });
  });
});
