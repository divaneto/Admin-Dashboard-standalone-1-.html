import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { ensureSchema, query } from "@/lib/db";
import { resetDatabase, closeTestPool } from "../helpers/db";
import { resetCookieJar } from "../setup/nextMocks";
import { createUserAccount, createSession } from "@/lib/auth";
import { POST } from "@/app/api/import/preview/route";

function previewRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/import/preview", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/import/preview", () => {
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

  it("requires a session", async () => {
    const res = await POST(previewRequest({ entity: "contact", csv: "Name\nJane" }));
    expect(res.status).toBe(401);
  });

  it("maps CSV columns by export label, classifies new/duplicate/invalid rows", async () => {
    const userId = await createUserAccount("importer@test.local", "password123");
    await createSession(userId);

    await query("INSERT INTO contacts (name, email) VALUES ('Existing Person', 'existing@test.local')");

    const csv = [
      "Name,Company,Role,Email,Phone,Notes",
      "New Person,Acme,Manager,new@test.local,0871234567,Some notes",
      "Existing Person,,,existing@test.local,,", // duplicate by name+email
      ",Acme,,missing-name@test.local,,", // invalid: missing required Name
    ].join("\n");

    const res = await POST(previewRequest({ entity: "contact", csv }));
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.counts).toEqual({ total: 3, new: 1, duplicate: 1, invalid: 1 });
    const byStatus = Object.fromEntries(json.rows.map((r: { status: string; data: { name: string } }) => [r.status, r.data.name]));
    expect(byStatus.new).toBe("New Person");
    expect(byStatus.duplicate).toBe("Existing Person");
    expect(json.rows.find((r: { status: string }) => r.status === "invalid").reason).toMatch(/Missing required field/i);
  });

  it("flags duplicates within the same file, not only against the database", async () => {
    const userId = await createUserAccount("importer2@test.local", "password123");
    await createSession(userId);
    const csv = ["Name,Email", "Dup Person,dup@test.local", "Dup Person,dup@test.local"].join("\n");
    const res = await POST(previewRequest({ entity: "contact", csv }));
    const json = await res.json();
    expect(json.counts).toEqual({ total: 2, new: 1, duplicate: 1, invalid: 0 });
  });

  it("preserves a row's id only when it is a valid, non-colliding UUID", async () => {
    const userId = await createUserAccount("importer3@test.local", "password123");
    await createSession(userId);
    const existing = await query<{ id: string }>(
      "INSERT INTO contacts (name) VALUES ('Taken') RETURNING id"
    );
    const csv = [
      "Id,Name",
      `${existing[0].id},Colliding Name`, // id already in use -> not preserved
      "not-a-uuid,Bad Id Name", // invalid uuid -> not preserved
      "22222222-2222-2222-2222-222222222222,Fresh Id Name",
    ].join("\n");
    const res = await POST(previewRequest({ entity: "contact", csv }));
    const json = await res.json();
    const rows = json.rows as { data: { name: string }; id: string | null }[];
    expect(rows.find((r) => r.data.name === "Colliding Name")?.id).toBeNull();
    expect(rows.find((r) => r.data.name === "Bad Id Name")?.id).toBeNull();
    expect(rows.find((r) => r.data.name === "Fresh Id Name")?.id).toBe(
      "22222222-2222-2222-2222-222222222222"
    );
  });

  it("rejects an unknown entity or non-string csv", async () => {
    const userId = await createUserAccount("importer4@test.local", "password123");
    await createSession(userId);
    expect((await POST(previewRequest({ entity: "not_real", csv: "a\nb" }))).status).toBe(400);
    expect((await POST(previewRequest({ entity: "contact", csv: 123 }))).status).toBe(400);
  });
});
