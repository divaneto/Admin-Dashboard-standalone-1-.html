import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { ensureSchema, query, queryOne } from "@/lib/db";
import { resetDatabase, closeTestPool } from "../helpers/db";
import { resetCookieJar, RedirectSignal } from "../setup/nextMocks";
import { createUserAccount, createSession } from "@/lib/auth";
import { RECORD_TYPE_ORDER, RECORD_TYPES } from "@/lib/recordTypes";
import {
  createProjectAction,
  updateProjectAction,
  deleteProjectAction,
  createRecordAction,
  updateRecordAction,
  deleteRecordAction,
  updateRecordStatusAction,
  createContactAction,
  updateContactAction,
  deleteContactAction,
  createSupplierAction,
  deleteSupplierAction,
  createEmployeeAction,
  updateEmployeeAction,
  deleteEmployeeAction,
  saveTimesheetWeekAction,
  linkEmployeeToProjectAction,
  unlinkEmployeeFromProjectAction,
  linkProjectToEmployeeAction,
  unlinkProjectFromEmployeeAction,
  linkContactToProjectAction,
  unlinkContactFromProjectAction,
  linkSupplierToProjectAction,
  unlinkSupplierFromProjectAction,
  createShareLinkAction,
  submitShareRequestAction,
  createManualRequestAction,
  setRequestStatusAction,
  confirmImportAction,
  createTeamUserAction,
  deleteTeamUserAction,
} from "@/lib/actions";
import { generateShareToken } from "@/lib/share";

function fd(values: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

/** Every redirecting action throws RedirectSignal (see tests/setup/nextMocks.ts). */
async function captureRedirect(action: Promise<void>): Promise<string> {
  try {
    await action;
  } catch (e) {
    if (e instanceof RedirectSignal) return e.url;
    throw e;
  }
  throw new Error("Expected a redirect, but the action returned normally");
}

async function loginAsOwner(email = "owner-actions@test.local"): Promise<string> {
  const userId = await createUserAccount(email, "password123");
  await createSession(userId);
  return userId;
}

async function makeProject(name = "Test Project"): Promise<string> {
  const row = await queryOne<{ id: string }>(
    "INSERT INTO projects (project_name, contract_value) VALUES ($1, 1000) RETURNING id",
    [name]
  );
  return row!.id;
}

describe("lib/actions", () => {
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

  describe("permission checks: owner-only actions", () => {
    it("createProjectAction throws UNAUTHENTICATED without a session", async () => {
      await expect(createProjectAction(fd({ project_name: "Nope" }))).rejects.toThrow("UNAUTHENTICATED");
      const rows = await query("SELECT 1 FROM projects");
      expect(rows).toHaveLength(0);
    });

    it("createRecordAction throws UNAUTHENTICATED without a session", async () => {
      const projectId = await makeProject();
      await expect(
        createRecordAction("task", fd({ project_id: projectId, title: "Unauthorized task" }))
      ).rejects.toThrow("UNAUTHENTICATED");
    });

    it("deleteProjectAction throws UNAUTHENTICATED without a session (requireSessionEmail also requires auth)", async () => {
      const projectId = await makeProject();
      await expect(deleteProjectAction(projectId)).rejects.toThrow("UNAUTHENTICATED");
      const row = await queryOne("SELECT 1 FROM projects WHERE id=$1", [projectId]);
      expect(row).not.toBeNull();
    });

    it("createTeamUserAction throws UNAUTHENTICATED without a session", async () => {
      await expect(createTeamUserAction(fd({ email: "x@x.test", password: "password123" }))).rejects.toThrow(
        "UNAUTHENTICATED"
      );
    });
  });

  describe("projects CRUD + audit trail", () => {
    it("creates a project, redirects to it, and writes a create audit event", async () => {
      await loginAsOwner();
      const url = await captureRedirect(
        createProjectAction(
          fd({
            project_name: "Riverside Extension",
            client_name: "Client X",
            stage: "Live",
            contract_value: "12345.67",
          })
        )
      );
      expect(url).toMatch(/^\/projects\//);
      const id = url.split("/").pop()!;
      const project = await queryOne<{ project_name: string; contract_value: string }>(
        "SELECT project_name, contract_value FROM projects WHERE id=$1",
        [id]
      );
      expect(project?.project_name).toBe("Riverside Extension");
      expect(Number(project?.contract_value)).toBeCloseTo(12345.67);

      const audit = await queryOne<{ action: string; entity_type: string }>(
        "SELECT action, entity_type FROM audit_events WHERE entity_id=$1",
        [id]
      );
      expect(audit).toEqual({ action: "create", entity_type: "project" });
    });

    it("updates a project's fields", async () => {
      await loginAsOwner();
      const id = await makeProject();
      await captureRedirect(
        updateProjectAction(
          id,
          fd({ project_name: "Renamed", stage: "Complete", contract_value: "500" })
        )
      );
      const project = await queryOne<{ project_name: string; stage: string }>(
        "SELECT project_name, stage FROM projects WHERE id=$1",
        [id]
      );
      expect(project).toEqual({ project_name: "Renamed", stage: "Complete" });
    });

    it("deletes a project, cascading its records, and logs who deleted it", async () => {
      const ownerEmail = "deleter@test.local";
      await loginAsOwner(ownerEmail);
      const id = await makeProject();
      await query("INSERT INTO tasks (project_id, title) VALUES ($1, 'child task')", [id]);

      await captureRedirect(deleteProjectAction(id));

      expect(await queryOne("SELECT 1 FROM projects WHERE id=$1", [id])).toBeNull();
      expect(await queryOne("SELECT 1 FROM tasks WHERE project_id=$1", [id])).toBeNull();
      const audit = await queryOne<{ actor: string | null; action: string }>(
        "SELECT actor, action FROM audit_events WHERE entity_id=$1 AND entity_type='project'",
        [id]
      );
      expect(audit).toEqual({ actor: ownerEmail, action: "delete" });
    });
  });

  describe("generic record-type CRUD (all 8 record types)", () => {
    for (const typeKey of RECORD_TYPE_ORDER) {
      const def = RECORD_TYPES[typeKey];
      const titleField = def.titleField;

      it(`${typeKey}: create / update / delete round-trip + audit events`, async () => {
        await loginAsOwner();
        const projectId = await makeProject();

        const createValues: Record<string, string> = { project_id: projectId, [titleField]: `First ${typeKey}` };
        const createUrl = await captureRedirect(createRecordAction(typeKey, fd(createValues)));
        expect(createUrl).toBe(`/projects/${projectId}`);

        const created = await queryOne<Record<string, unknown>>(
          `SELECT * FROM ${def.table} WHERE project_id=$1`,
          [projectId]
        );
        expect(created).not.toBeNull();
        expect(created![titleField]).toBe(`First ${typeKey}`);
        const recordId = String(created!.id);

        const createAudit = await queryOne<{ action: string; entity_type: string }>(
          "SELECT action, entity_type FROM audit_events WHERE entity_id=$1",
          [recordId]
        );
        expect(createAudit).toEqual({ action: "create", entity_type: typeKey });

        // Update
        await captureRedirect(
          updateRecordAction(typeKey, recordId, projectId, fd({ [titleField]: `Updated ${typeKey}` }))
        );
        const updated = await queryOne<Record<string, unknown>>(
          `SELECT ${titleField} AS title FROM ${def.table} WHERE id=$1`,
          [recordId]
        );
        expect(updated?.title).toBe(`Updated ${typeKey}`);
        const updateAudit = await queryOne(
          "SELECT 1 FROM audit_events WHERE entity_id=$1 AND action='update'",
          [recordId]
        );
        expect(updateAudit).not.toBeNull();

        // Delete
        await captureRedirect(deleteRecordAction(typeKey, recordId, projectId));
        expect(await queryOne(`SELECT 1 FROM ${def.table} WHERE id=$1`, [recordId])).toBeNull();
        const deleteAudit = await queryOne(
          "SELECT 1 FROM audit_events WHERE entity_id=$1 AND action='delete'",
          [recordId]
        );
        expect(deleteAudit).not.toBeNull();
      });

      it(`${typeKey}: create rejects a missing required title field`, async () => {
        await loginAsOwner();
        const projectId = await makeProject();
        await expect(createRecordAction(typeKey, fd({ project_id: projectId }))).rejects.toThrow();
        expect(await queryOne(`SELECT 1 FROM ${def.table} WHERE project_id=$1`, [projectId])).toBeNull();
      });

      const statusField = def.fields.find((f) => f.type === "select" && f.options)?.name;
      if (statusField) {
        it(`${typeKey}: updateRecordStatusAction changes status and logs a status_change audit event`, async () => {
          await loginAsOwner();
          const projectId = await makeProject();
          const row = await queryOne<{ id: string }>(
            `INSERT INTO ${def.table} (project_id, ${titleField}) VALUES ($1, 'x') RETURNING id`,
            [projectId]
          );
          const statusDef = def.fields.find((f) => f.name === statusField)!;
          const newStatus = statusDef.options!.find((o) => o !== statusDef.default) || statusDef.options![0];

          await updateRecordStatusAction(typeKey, row!.id, projectId, statusField, newStatus);

          const after = await queryOne<Record<string, unknown>>(
            `SELECT ${statusField} AS status FROM ${def.table} WHERE id=$1`,
            [row!.id]
          );
          expect(after?.status).toBe(newStatus);
          const audit = await queryOne<{ details: { status: string } }>(
            "SELECT details FROM audit_events WHERE entity_id=$1 AND action='status_change'",
            [row!.id]
          );
          expect(audit?.details.status).toBe(newStatus);
        });

        it(`${typeKey}: updateRecordStatusAction rejects an unknown status field name`, async () => {
          await loginAsOwner();
          const projectId = await makeProject();
          const row = await queryOne<{ id: string }>(
            `INSERT INTO ${def.table} (project_id, ${titleField}) VALUES ($1, 'x') RETURNING id`,
            [projectId]
          );
          await expect(
            updateRecordStatusAction(typeKey, row!.id, projectId, "attachment_data", "evil")
          ).rejects.toThrow("Unknown status field");
        });
      }
    }

    it("rejects an unknown record type key", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      await expect(createRecordAction("not_a_real_type", fd({ project_id: projectId }))).rejects.toThrow(
        "Unknown record type"
      );
    });
  });

  describe("contacts & suppliers CRUD + linking to projects", () => {
    it("contact CRUD round-trip", async () => {
      await loginAsOwner();
      await captureRedirect(createContactAction(fd({ name: "Jane Doe", email: "jane@test.local" })));
      const contact = await queryOne<{ id: string; name: string }>("SELECT id, name FROM contacts");
      expect(contact?.name).toBe("Jane Doe");

      await captureRedirect(updateContactAction(contact!.id, fd({ name: "Jane Updated" })));
      expect((await queryOne<{ name: string }>("SELECT name FROM contacts WHERE id=$1", [contact!.id]))?.name).toBe(
        "Jane Updated"
      );

      await captureRedirect(deleteContactAction(contact!.id));
      expect(await queryOne("SELECT 1 FROM contacts WHERE id=$1", [contact!.id])).toBeNull();
    });

    it("supplier CRUD round-trip", async () => {
      await loginAsOwner();
      await captureRedirect(createSupplierAction(fd({ company_name: "ACME Plumbing" })));
      const supplier = await queryOne<{ id: string }>("SELECT id FROM suppliers_trades");
      await captureRedirect(deleteSupplierAction(supplier!.id));
      expect(await queryOne("SELECT 1 FROM suppliers_trades WHERE id=$1", [supplier!.id])).toBeNull();
    });

    it("links and unlinks a contact to a project", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      const contact = await queryOne<{ id: string }>(
        "INSERT INTO contacts (name) VALUES ('Linked Contact') RETURNING id"
      );
      await captureRedirect(linkContactToProjectAction(projectId, fd({ contact_id: contact!.id })));
      expect(
        await queryOne("SELECT 1 FROM project_contacts WHERE project_id=$1 AND contact_id=$2", [
          projectId,
          contact!.id,
        ])
      ).not.toBeNull();

      await unlinkContactFromProjectAction(projectId, contact!.id);
      expect(
        await queryOne("SELECT 1 FROM project_contacts WHERE project_id=$1 AND contact_id=$2", [
          projectId,
          contact!.id,
        ])
      ).toBeNull();
    });

    it("links and unlinks a supplier to a project", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      const supplier = await queryOne<{ id: string }>(
        "INSERT INTO suppliers_trades (company_name) VALUES ('Linked Supplier') RETURNING id"
      );
      await captureRedirect(linkSupplierToProjectAction(projectId, fd({ supplier_id: supplier!.id })));
      expect(
        await queryOne("SELECT 1 FROM project_suppliers WHERE project_id=$1 AND supplier_id=$2", [
          projectId,
          supplier!.id,
        ])
      ).not.toBeNull();

      await unlinkSupplierFromProjectAction(projectId, supplier!.id);
      expect(
        await queryOne("SELECT 1 FROM project_suppliers WHERE project_id=$1 AND supplier_id=$2", [
          projectId,
          supplier!.id,
        ])
      ).toBeNull();
    });

    it("deleting a contact un-links it from projects without deleting the project", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      const contact = await queryOne<{ id: string }>("INSERT INTO contacts (name) VALUES ('X') RETURNING id");
      await query("INSERT INTO project_contacts (project_id, contact_id) VALUES ($1,$2)", [projectId, contact!.id]);
      await captureRedirect(deleteContactAction(contact!.id));
      expect(await queryOne("SELECT 1 FROM projects WHERE id=$1", [projectId])).not.toBeNull();
      expect(await queryOne("SELECT 1 FROM project_contacts WHERE contact_id=$1", [contact!.id])).toBeNull();
    });
  });

  describe("employees & timesheet (WRC)", () => {
    it("employee CRUD round-trip, including the active flag", async () => {
      await loginAsOwner();
      await captureRedirect(createEmployeeAction(fd({ full_name: "Site Worker" })));
      const employee = await queryOne<{ id: string; full_name: string; active: boolean }>(
        "SELECT id, full_name, active FROM employees"
      );
      expect(employee?.full_name).toBe("Site Worker");
      expect(employee?.active).toBe(true);

      // No "active" field in the submitted form == the checkbox was
      // unchecked by the browser, so this must turn active off.
      await captureRedirect(updateEmployeeAction(employee!.id, fd({ full_name: "Site Worker" })));
      expect((await queryOne<{ active: boolean }>("SELECT active FROM employees WHERE id=$1", [employee!.id]))?.active).toBe(
        false
      );

      await captureRedirect(deleteEmployeeAction(employee!.id));
      expect(await queryOne("SELECT 1 FROM employees WHERE id=$1", [employee!.id])).toBeNull();
    });

    it("deleting an employee cascades their timesheet rows without touching the project", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      const employee = await queryOne<{ id: string }>("INSERT INTO employees (full_name) VALUES ('X') RETURNING id");
      await query("INSERT INTO timesheet_entries (employee_id, project_id, work_date, hours_worked) VALUES ($1,$2,'2026-11-02',8)", [
        employee!.id,
        projectId,
      ]);
      await captureRedirect(deleteEmployeeAction(employee!.id));
      expect(await queryOne("SELECT 1 FROM projects WHERE id=$1", [projectId])).not.toBeNull();
      expect(await queryOne("SELECT 1 FROM timesheet_entries WHERE employee_id=$1", [employee!.id])).toBeNull();
    });

    it("saveTimesheetWeekAction upserts logged hours and deletes cleared cells", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      const employee = await queryOne<{ id: string }>(
        "INSERT INTO employees (full_name) VALUES ('Worker') RETURNING id"
      );

      await captureRedirect(
        saveTimesheetWeekAction(
          fd({
            week_start: "2026-11-02",
            [`project__${employee!.id}__2026-11-02`]: projectId,
            [`hours__${employee!.id}__2026-11-02`]: "8",
            [`project__${employee!.id}__2026-11-03`]: projectId,
            [`hours__${employee!.id}__2026-11-03`]: "7.5",
          })
        )
      );
      const logged = await query<{ work_date: string; hours_worked: string }>(
        "SELECT work_date::text AS work_date, hours_worked FROM timesheet_entries WHERE employee_id=$1 ORDER BY work_date",
        [employee!.id]
      );
      expect(logged).toHaveLength(2);
      expect(Number(logged[0].hours_worked)).toBe(8);
      expect(Number(logged[1].hours_worked)).toBe(7.5);

      // Re-saving the same week with one cell corrected and one cell
      // cleared must upsert the first and delete the second, not just add.
      await captureRedirect(
        saveTimesheetWeekAction(
          fd({
            week_start: "2026-11-02",
            [`project__${employee!.id}__2026-11-02`]: projectId,
            [`hours__${employee!.id}__2026-11-02`]: "4",
            [`project__${employee!.id}__2026-11-03`]: projectId,
            [`hours__${employee!.id}__2026-11-03`]: "",
          })
        )
      );
      const after = await query<{ work_date: string; hours_worked: string }>(
        "SELECT work_date::text AS work_date, hours_worked FROM timesheet_entries WHERE employee_id=$1",
        [employee!.id]
      );
      expect(after).toHaveLength(1);
      expect(after[0].work_date.slice(0, 10)).toBe("2026-11-02");
      expect(Number(after[0].hours_worked)).toBe(4);
    });

    it("saveTimesheetWeekAction lets the same employee work a different project on a different day", async () => {
      await loginAsOwner();
      const projectA = await makeProject("Timesheet Project A");
      const projectB = await makeProject("Timesheet Project B");
      const employee = await queryOne<{ id: string }>(
        "INSERT INTO employees (full_name) VALUES ('Multi-job Worker') RETURNING id"
      );

      await captureRedirect(
        saveTimesheetWeekAction(
          fd({
            week_start: "2026-11-02",
            [`project__${employee!.id}__2026-11-02`]: projectA,
            [`hours__${employee!.id}__2026-11-02`]: "8",
            [`project__${employee!.id}__2026-11-03`]: projectB,
            [`hours__${employee!.id}__2026-11-03`]: "6",
          })
        )
      );
      const logged = await query<{ project_id: string; work_date: string; hours_worked: string }>(
        "SELECT project_id, work_date::text AS work_date, hours_worked FROM timesheet_entries WHERE employee_id=$1 ORDER BY work_date",
        [employee!.id]
      );
      expect(logged).toHaveLength(2);
      expect(logged[0].project_id).toBe(projectA);
      expect(logged[1].project_id).toBe(projectB);

      // Switching the same day from one project to another must move the
      // entry, not create a second one for that day.
      await captureRedirect(
        saveTimesheetWeekAction(
          fd({
            week_start: "2026-11-02",
            [`project__${employee!.id}__2026-11-02`]: projectB,
            [`hours__${employee!.id}__2026-11-02`]: "8",
          })
        )
      );
      const afterSwitch = await query<{ project_id: string }>(
        "SELECT project_id FROM timesheet_entries WHERE employee_id=$1 AND work_date='2026-11-02'",
        [employee!.id]
      );
      expect(afterSwitch).toHaveLength(1);
      expect(afterSwitch[0].project_id).toBe(projectB);
    });

    it("saveTimesheetWeekAction logs hours against no project when a job isn't in the CRM yet", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      const employee = await queryOne<{ id: string }>(
        "INSERT INTO employees (full_name) VALUES ('No-project Worker') RETURNING id"
      );

      await captureRedirect(
        saveTimesheetWeekAction(
          fd({
            week_start: "2026-11-02",
            [`project__${employee!.id}__2026-11-02`]: "",
            [`hours__${employee!.id}__2026-11-02`]: "8",
          })
        )
      );
      const logged = await query<{ project_id: string | null; hours_worked: string }>(
        "SELECT project_id, hours_worked FROM timesheet_entries WHERE employee_id=$1 AND work_date='2026-11-02'",
        [employee!.id]
      );
      expect(logged).toHaveLength(1);
      expect(logged[0].project_id).toBeNull();
      expect(Number(logged[0].hours_worked)).toBe(8);

      // Assigning a project to that same day later must update the row,
      // not add a second one for the day.
      await captureRedirect(
        saveTimesheetWeekAction(
          fd({
            week_start: "2026-11-02",
            [`project__${employee!.id}__2026-11-02`]: projectId,
            [`hours__${employee!.id}__2026-11-02`]: "8",
          })
        )
      );
      const afterAssign = await query<{ project_id: string | null }>(
        "SELECT project_id FROM timesheet_entries WHERE employee_id=$1 AND work_date='2026-11-02'",
        [employee!.id]
      );
      expect(afterAssign).toHaveLength(1);
      expect(afterAssign[0].project_id).toBe(projectId);
    });

    // Regression test for a real production bug: the real browser form
    // submits every day's project/hours fields, including blank ones for
    // every day the owner didn't touch, as empty strings — not just the
    // keys a test happens to set. Hand-built FormData that only includes
    // the "interesting" keys (as every other case above does) can't catch
    // a bug that only fires when an empty-string field is actually
    // present, so this test deliberately includes all 7 days exactly as a
    // real weekly grid submission would.
    it("saveTimesheetWeekAction handles a full week submission with every day's fields present, most left blank", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      const employee = await queryOne<{ id: string }>(
        "INSERT INTO employees (full_name) VALUES ('Full-week Worker') RETURNING id"
      );
      const weekDates = [
        "2026-11-02",
        "2026-11-03",
        "2026-11-04",
        "2026-11-05",
        "2026-11-06",
        "2026-11-07",
        "2026-11-08",
      ];
      const values: Record<string, string> = { week_start: weekDates[0] };
      for (const date of weekDates) {
        values[`project__${employee!.id}__${date}`] = "";
        values[`hours__${employee!.id}__${date}`] = "";
      }
      values[`project__${employee!.id}__${weekDates[0]}`] = projectId;
      values[`hours__${employee!.id}__${weekDates[0]}`] = "8";

      await captureRedirect(saveTimesheetWeekAction(fd(values)));

      const logged = await query<{ work_date: string; hours_worked: string }>(
        "SELECT work_date::text AS work_date, hours_worked FROM timesheet_entries WHERE employee_id=$1",
        [employee!.id]
      );
      expect(logged).toHaveLength(1);
      expect(logged[0].work_date.slice(0, 10)).toBe(weekDates[0]);
      expect(Number(logged[0].hours_worked)).toBe(8);
    });

    it("on-site headcount for a project/day counts distinct employees only", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      const otherProjectId = await makeProject("Other Project");
      const a = await queryOne<{ id: string }>("INSERT INTO employees (full_name) VALUES ('A') RETURNING id");
      const b = await queryOne<{ id: string }>("INSERT INTO employees (full_name) VALUES ('B') RETURNING id");
      const c = await queryOne<{ id: string }>("INSERT INTO employees (full_name) VALUES ('C') RETURNING id");

      await query(
        "INSERT INTO timesheet_entries (employee_id, project_id, work_date, hours_worked) VALUES ($1,$2,CURRENT_DATE,8), ($3,$2,CURRENT_DATE,4)",
        [a!.id, projectId, b!.id]
      );
      // A different employee's hours on a different project today, and
      // this project's hours on a different day, must not be counted.
      await query(
        "INSERT INTO timesheet_entries (employee_id, project_id, work_date, hours_worked) VALUES ($1,$2,CURRENT_DATE,8)",
        [c!.id, otherProjectId]
      );
      await query(
        "INSERT INTO timesheet_entries (employee_id, project_id, work_date, hours_worked) VALUES ($1,$2,'2020-01-01',8)",
        [b!.id, projectId]
      );

      const row = await queryOne<{ count: string }>(
        "SELECT COUNT(DISTINCT employee_id)::text AS count FROM timesheet_entries WHERE project_id=$1 AND work_date=CURRENT_DATE",
        [projectId]
      );
      expect(Number(row?.count)).toBe(2);
    });

    it("links and unlinks an employee to a project", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      const employee = await queryOne<{ id: string }>(
        "INSERT INTO employees (full_name) VALUES ('Staffed Employee') RETURNING id"
      );
      await captureRedirect(linkEmployeeToProjectAction(projectId, fd({ employee_id: employee!.id })));
      expect(
        await queryOne("SELECT 1 FROM project_employees WHERE project_id=$1 AND employee_id=$2", [
          projectId,
          employee!.id,
        ])
      ).not.toBeNull();

      await unlinkEmployeeFromProjectAction(projectId, employee!.id);
      expect(
        await queryOne("SELECT 1 FROM project_employees WHERE project_id=$1 AND employee_id=$2", [
          projectId,
          employee!.id,
        ])
      ).toBeNull();
    });

    it("deleting an employee un-links it from projects without deleting the project", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      const employee = await queryOne<{ id: string }>("INSERT INTO employees (full_name) VALUES ('Y') RETURNING id");
      await query("INSERT INTO project_employees (project_id, employee_id) VALUES ($1,$2)", [projectId, employee!.id]);
      await captureRedirect(deleteEmployeeAction(employee!.id));
      expect(await queryOne("SELECT 1 FROM projects WHERE id=$1", [projectId])).not.toBeNull();
      expect(await queryOne("SELECT 1 FROM project_employees WHERE employee_id=$1", [employee!.id])).toBeNull();
    });

    it("links and unlinks a project to an employee from the Employees-roster side (same table, reverse direction)", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      const employee = await queryOne<{ id: string }>(
        "INSERT INTO employees (full_name) VALUES ('Multi-project Employee') RETURNING id"
      );
      await captureRedirect(linkProjectToEmployeeAction(employee!.id, fd({ project_id: projectId })));
      expect(
        await queryOne("SELECT 1 FROM project_employees WHERE project_id=$1 AND employee_id=$2", [
          projectId,
          employee!.id,
        ])
      ).not.toBeNull();

      await unlinkProjectFromEmployeeAction(employee!.id, projectId);
      expect(
        await queryOne("SELECT 1 FROM project_employees WHERE project_id=$1 AND employee_id=$2", [
          projectId,
          employee!.id,
        ])
      ).toBeNull();
    });

    it("links the same employee to multiple projects", async () => {
      await loginAsOwner();
      const projectA = await makeProject("Project A");
      const projectB = await makeProject("Project B");
      const employee = await queryOne<{ id: string }>(
        "INSERT INTO employees (full_name) VALUES ('Busy Employee') RETURNING id"
      );
      await captureRedirect(linkProjectToEmployeeAction(employee!.id, fd({ project_id: projectA })));
      await captureRedirect(linkProjectToEmployeeAction(employee!.id, fd({ project_id: projectB })));
      const links = await query("SELECT project_id FROM project_employees WHERE employee_id=$1 ORDER BY project_id", [
        employee!.id,
      ]);
      expect(links).toHaveLength(2);
    });
  });

  describe("share links + request identity locking", () => {
    it("creates a share link requiring recipient name and email, and logs who created it", async () => {
      const ownerEmail = "sharer@test.local";
      await loginAsOwner(ownerEmail);
      const projectId = await makeProject();
      await createShareLinkAction(
        projectId,
        fd({ recipient_name: "Jane Client", recipient_email: "jane@client.test" })
      );
      const link = await queryOne<{ recipient_name: string; recipient_email: string; token: string }>(
        "SELECT recipient_name, recipient_email, token FROM project_share_links WHERE project_id=$1",
        [projectId]
      );
      expect(link).toEqual(
        expect.objectContaining({ recipient_name: "Jane Client", recipient_email: "jane@client.test" })
      );
      const audit = await queryOne<{ actor: string }>(
        "SELECT actor FROM audit_events WHERE entity_type='share_link' AND entity_id=$1",
        [projectId]
      );
      expect(audit?.actor).toBe(ownerEmail);
    });

    it("rejects creating a share link without a recipient name/email", async () => {
      await loginAsOwner();
      const projectId = await makeProject();
      await expect(createShareLinkAction(projectId, fd({ recipient_name: "", recipient_email: "" }))).rejects.toThrow(
        /required/i
      );
    });

    it("submitShareRequestAction locks the requester identity to the share link's own recipient, ignoring any posted identity fields", async () => {
      const projectId = await makeProject();
      const token = generateShareToken();
      await query(
        "INSERT INTO project_share_links (project_id, token, label, recipient_name, recipient_email) VALUES ($1,$2,'L','Jane Client','jane@client.test')",
        [projectId, token]
      );

      // Even if a tampered client posted other identity-looking fields, the
      // action never reads them — only `message` (and optional `photo`).
      const url = await captureRedirect(
        submitShareRequestAction(
          token,
          fd({
            message: "Please fix the gate.",
            requester_name: "Attacker Impersonator",
            requester_email: "attacker@evil.test",
          })
        )
      );
      expect(url).toBe(`/share/${token}?sent=1`);

      const request = await queryOne<{ requester_name: string; requester_email: string; message: string }>(
        "SELECT requester_name, requester_email, message FROM project_requests WHERE project_id=$1",
        [projectId]
      );
      expect(request).toEqual({
        requester_name: "Jane Client",
        requester_email: "jane@client.test",
        message: "Please fix the gate.",
      });

      const audit = await queryOne<{ actor: string }>(
        "SELECT actor FROM audit_events WHERE entity_type='request'"
      );
      expect(audit?.actor).toBe("Jane Client <jane@client.test>");
    });

    it("submitShareRequestAction rejects a revoked or unknown token", async () => {
      await expect(submitShareRequestAction("unknown-token", fd({ message: "hi" }))).rejects.toThrow(
        /no longer valid/i
      );
    });

    it("submitShareRequestAction rejects an empty message", async () => {
      const projectId = await makeProject();
      const token = generateShareToken();
      await query(
        "INSERT INTO project_share_links (project_id, token, label, recipient_name, recipient_email) VALUES ($1,$2,'L','N','n@x.test')",
        [projectId, token]
      );
      await expect(submitShareRequestAction(token, fd({ message: "   " }))).rejects.toThrow(/required/i);
    });

    it("createManualRequestAction always files under the logged-in owner's own email, not a posted field", async () => {
      const ownerEmail = "manual-filer@test.local";
      await loginAsOwner(ownerEmail);
      const projectId = await makeProject();
      await captureRedirect(
        createManualRequestAction(
          fd({
            project_id: projectId,
            message: "Owner-filed request",
            requester_name: "Someone Else",
            requester_email: "someone@else.test",
          })
        )
      );
      const request = await queryOne<{ requester_name: string; requester_email: string }>(
        "SELECT requester_name, requester_email FROM project_requests WHERE project_id=$1",
        [projectId]
      );
      expect(request).toEqual({ requester_name: ownerEmail, requester_email: ownerEmail });
    });

    it("setRequestStatusAction records who changed status and when (audit trail)", async () => {
      const ownerEmail = "status-changer@test.local";
      await loginAsOwner(ownerEmail);
      const projectId = await makeProject();
      const request = await queryOne<{ id: string }>(
        "INSERT INTO project_requests (project_id, requester_name, message) VALUES ($1,'R','m') RETURNING id"
      , [projectId]);
      await setRequestStatusAction(request!.id, projectId, "resolved");
      const updated = await queryOne<{ status: string }>(
        "SELECT status FROM project_requests WHERE id=$1",
        [request!.id]
      );
      expect(updated?.status).toBe("resolved");
      const audit = await queryOne<{ actor: string; details: { status: string } }>(
        "SELECT actor, details FROM audit_events WHERE entity_id=$1 AND action='status_change'",
        [request!.id]
      );
      expect(audit).toEqual({ actor: ownerEmail, details: { status: "resolved" } });
    });
  });

  describe("CSV import field mapping (confirmImportAction)", () => {
    it("imports new contact rows with coerced field values and logs an import audit event", async () => {
      const ownerEmail = "importer@test.local";
      await loginAsOwner(ownerEmail);
      const rows = [
        { id: null, data: { name: "Imported Jane", company: "Acme", role: "", email: "jane@acme.test", phone: "", notes: "" } },
      ];
      await captureRedirect(confirmImportAction("contact", fd({ rows: JSON.stringify(rows) })));
      const contact = await queryOne<{ name: string; company: string; role: string | null }>(
        "SELECT name, company, role FROM contacts WHERE email='jane@acme.test'"
      );
      expect(contact).toEqual({ name: "Imported Jane", company: "Acme", role: null });
      const audit = await queryOne<{ actor: string; details: { imported: number } }>(
        "SELECT actor, details FROM audit_events WHERE entity_type='contact' AND action='import'"
      );
      expect(audit).toEqual({ actor: ownerEmail, details: { imported: 1 } });
    });

    it("coerces numeric and default fields for project imports", async () => {
      await loginAsOwner();
      const rows = [
        { id: null, data: { project_name: "Imported Project", client_name: "", site_address: "", stage: "", contract_value: "2500.75", next_action: "", follow_up_date: "" } },
      ];
      await captureRedirect(confirmImportAction("project", fd({ rows: JSON.stringify(rows) })));
      const project = await queryOne<{ stage: string; contract_value: string; follow_up_date: string | null }>(
        "SELECT stage, contract_value, follow_up_date FROM projects WHERE project_name='Imported Project'"
      );
      expect(project?.stage).toBe("Live"); // field default applied
      expect(Number(project?.contract_value)).toBeCloseTo(2500.75);
      expect(project?.follow_up_date).toBeNull();
    });

    it("preserves a client-supplied id when provided (re-import scenario)", async () => {
      await loginAsOwner();
      const fixedId = "11111111-1111-1111-1111-111111111111";
      const rows = [{ id: fixedId, data: { name: "Fixed Id Contact", company: "", role: "", email: "", phone: "", notes: "" } }];
      await captureRedirect(confirmImportAction("contact", fd({ rows: JSON.stringify(rows) })));
      const contact = await queryOne<{ id: string }>("SELECT id FROM contacts WHERE name='Fixed Id Contact'");
      expect(contact?.id).toBe(fixedId);
    });

    it("rejects an unknown import entity", async () => {
      await loginAsOwner();
      await expect(confirmImportAction("not_a_real_entity", fd({ rows: "[]" }))).rejects.toThrow(
        "Unknown import entity"
      );
    });

    it("rejects malformed JSON in the rows payload", async () => {
      await loginAsOwner();
      await expect(confirmImportAction("contact", fd({ rows: "{not json" }))).rejects.toThrow(
        /malformed import payload/i
      );
    });
  });

  describe("team / account management actions", () => {
    it("createTeamUserAction adds an account and logs who added it", async () => {
      const ownerEmail = "team-admin@test.local";
      await loginAsOwner(ownerEmail);
      await captureRedirect(createTeamUserAction(fd({ email: "newhire@test.local", password: "password123" })));
      const user = await queryOne<{ email: string }>("SELECT email FROM users WHERE email='newhire@test.local'");
      expect(user).not.toBeNull();
      const audit = await queryOne<{ actor: string }>(
        "SELECT actor FROM audit_events WHERE entity_type='user' AND action='create'"
      );
      expect(audit?.actor).toBe(ownerEmail);
    });

    it("createTeamUserAction redirects with an error for a duplicate email instead of throwing", async () => {
      await loginAsOwner();
      await createUserAccount("dupe@test.local", "password123");
      const url = await captureRedirect(createTeamUserAction(fd({ email: "dupe@test.local", password: "password123" })));
      expect(url).toBe("/team?error=email_in_use");
    });

    it("deleteTeamUserAction removes a non-last account and logs who removed it", async () => {
      const ownerEmail = "team-admin2@test.local";
      await loginAsOwner(ownerEmail);
      const toDelete = await createUserAccount("removable@test.local", "password123");
      await captureRedirect(deleteTeamUserAction(toDelete));
      expect(await queryOne("SELECT 1 FROM users WHERE id=$1", [toDelete])).toBeNull();
      const audit = await queryOne<{ actor: string }>(
        "SELECT actor FROM audit_events WHERE entity_type='user' AND action='delete' AND entity_id=$1",
        [toDelete]
      );
      expect(audit?.actor).toBe(ownerEmail);
    });

    it("deleteTeamUserAction redirects with an error instead of deleting the last remaining account", async () => {
      const soleUserId = await loginAsOwner("only-one@test.local");
      const url = await captureRedirect(deleteTeamUserAction(soleUserId));
      expect(url).toBe("/team?error=last_account");
      expect(await queryOne("SELECT 1 FROM users WHERE id=$1", [soleUserId])).not.toBeNull();
    });
  });
});
