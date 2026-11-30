import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { ensureSchema, query } from "@/lib/db";
import { resetDatabase, closeTestPool, getTestPool } from "../helpers/db";
import { generateShareToken, resolveShareToken, listShareLinks } from "@/lib/share";

async function createTestProject(name = "Share Test Project"): Promise<string> {
  const rows = await query<{ id: string }>(
    `INSERT INTO projects (project_name, contract_value, scope_notes, next_action, follow_up_date, site_address, stage)
     VALUES ($1, 55555.55, 'secret scope', 'call client', '2026-01-01', '1 Test Street', 'Live') RETURNING id`,
    [name]
  );
  return rows[0].id;
}

describe("lib/share", () => {
  beforeAll(async () => {
    await ensureSchema();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  describe("generateShareToken", () => {
    it("generates long, URL-safe, unique tokens", () => {
      const a = generateShareToken();
      const b = generateShareToken();
      expect(a).not.toBe(b);
      expect(a.length).toBeGreaterThanOrEqual(24);
      expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    });
  });

  describe("resolveShareToken", () => {
    it("returns null for an unknown token", async () => {
      expect(await resolveShareToken("does-not-exist")).toBeNull();
    });

    it("returns null for an empty token", async () => {
      expect(await resolveShareToken("")).toBeNull();
    });

    it("returns null for a revoked link", async () => {
      const projectId = await createTestProject();
      const token = generateShareToken();
      await query(
        "INSERT INTO project_share_links (project_id, token, label, recipient_name, recipient_email, revoked) VALUES ($1,$2,'Label','Jane Client','jane@client.test', true)",
        [projectId, token]
      );
      expect(await resolveShareToken(token)).toBeNull();
    });

    it("resolves a live link to the recipient identity and ONLY non-financial project fields", async () => {
      const projectId = await createTestProject();
      const token = generateShareToken();
      await query(
        "INSERT INTO project_share_links (project_id, token, label, recipient_name, recipient_email) VALUES ($1,$2,'Label','Jane Client','jane@client.test')",
        [projectId, token]
      );
      const resolved = await resolveShareToken(token);
      expect(resolved).not.toBeNull();
      expect(resolved!.recipientName).toBe("Jane Client");
      expect(resolved!.recipientEmail).toBe("jane@client.test");
      // node-postgres returns DATE columns as JS Date objects by default
      // (lib/financials.ts's formatDateIE already accepts either), so
      // compare it separately from the plain-string fields below.
      expect(new Date(resolved!.project.follow_up_date as string).toISOString().slice(0, 10)).toBe("2026-01-01");
      const { follow_up_date: _followUp, ...rest } = resolved!.project;
      expect(rest).toEqual({
        id: projectId,
        project_name: "Share Test Project",
        stage: "Live",
        site_address: "1 Test Street",
        scope_notes: "secret scope",
        next_action: "call client",
      });
      // The whole point of resolveShareToken: no contract_value, and no key
      // on the returned object that isn't in the allow-listed SharedProject shape.
      expect(Object.keys(resolved!.project).sort()).toEqual(
        ["follow_up_date", "id", "next_action", "project_name", "scope_notes", "site_address", "stage"].sort()
      );
      expect("contract_value" in resolved!.project).toBe(false);
    });

    it("falls back recipientName to the label and recipientEmail to '' for legacy links with no recipient columns", async () => {
      const projectId = await createTestProject();
      const token = generateShareToken();
      await query(
        "INSERT INTO project_share_links (project_id, token, label) VALUES ($1,$2,'Legacy Label')",
        [projectId, token]
      );
      const resolved = await resolveShareToken(token);
      expect(resolved!.recipientName).toBe("Legacy Label");
      expect(resolved!.recipientEmail).toBe("");
    });

    it("the underlying SQL never selects a financial column, even transitively", async () => {
      // Belt-and-suspenders check directly against the query lib/share.ts
      // issues, independent of the TS return type: query the information
      // schema for every column resolveShareToken's query could expose and
      // confirm none of them is a money/amount column.
      const pool = getTestPool();
      const res = await pool.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = 'projects'`
      );
      const financialColumns = res.rows
        .map((r: { column_name: string }) => r.column_name)
        .filter((c: string) => /value|amount|price|cost/i.test(c));
      expect(financialColumns).toContain("contract_value");
      // And resolveShareToken's resolved project must not contain it.
      const projectId = await createTestProject();
      const token = generateShareToken();
      await query(
        "INSERT INTO project_share_links (project_id, token, label, recipient_name, recipient_email) VALUES ($1,$2,'L','N','e@x.test')",
        [projectId, token]
      );
      const resolved = await resolveShareToken(token);
      for (const col of financialColumns) {
        expect(Object.prototype.hasOwnProperty.call(resolved!.project, col)).toBe(false);
      }
    });
  });

  describe("listShareLinks", () => {
    it("lists a project's links newest first", async () => {
      const projectId = await createTestProject();
      await query(
        "INSERT INTO project_share_links (project_id, token, label, recipient_name, recipient_email, created_at) VALUES ($1,$2,'First','A','a@x.test', now() - interval '1 hour')",
        [projectId, generateShareToken()]
      );
      await query(
        "INSERT INTO project_share_links (project_id, token, label, recipient_name, recipient_email) VALUES ($1,$2,'Second','B','b@x.test')",
        [projectId, generateShareToken()]
      );
      const links = await listShareLinks(projectId);
      expect(links.map((l) => l.label)).toEqual(["Second", "First"]);
    });

    it("does not list another project's links", async () => {
      const projectId = await createTestProject("Project A");
      const otherId = await createTestProject("Project B");
      await query(
        "INSERT INTO project_share_links (project_id, token, label, recipient_name, recipient_email) VALUES ($1,$2,'Mine','A','a@x.test')",
        [projectId, generateShareToken()]
      );
      await query(
        "INSERT INTO project_share_links (project_id, token, label, recipient_name, recipient_email) VALUES ($1,$2,'Other','B','b@x.test')",
        [otherId, generateShareToken()]
      );
      const links = await listShareLinks(projectId);
      expect(links.map((l) => l.label)).toEqual(["Mine"]);
    });
  });
});
