"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query, queryOne, ensureSchema } from "./db";
import { RECORD_TYPES, MAX_ATTACHMENT_BYTES } from "./recordTypes";
import {
  verifyLogin,
  createSession,
  destroySession,
  requireSession,
  requireSessionEmail,
  listUsers,
  createUserAccount,
  deleteUserAccount,
  setOwnPassword,
} from "./auth";
import { generateShareToken, resolveShareToken } from "./share";
import { IMPORT_ENTITIES, coerceValue } from "./importConfig";
import { uploadToBlob } from "./blob";

const MAX_REQUEST_PHOTO_BYTES = 8 * 1024 * 1024;

const GLOBAL_LIST_PATH: Record<string, string> = {
  enquiry: "enquiries",
  quotation: "quotations",
  variation: "variations",
  stage_payment: "stage-payments",
  task: "tasks",
  document: "documents",
  site_photo: "site-photos",
  communication: "communications",
};

export async function loginAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") || "");
  const password = String(formData.get("password") || "");
  const userId = await verifyLogin(email, password);
  if (!userId) {
    redirect("/login?error=1");
  }
  await createSession(userId);
  redirect("/projects");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

// ---- Projects ----

export async function createProjectAction(formData: FormData): Promise<void> {
  await requireSession();
  await ensureSchema();
  const row = await queryOne<{ id: string }>(
    `INSERT INTO projects (project_name, client_name, site_address, stage, contract_value, next_action, follow_up_date, scope_notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [
      String(formData.get("project_name") || ""),
      String(formData.get("client_name") || "") || null,
      String(formData.get("site_address") || "") || null,
      String(formData.get("stage") || "Live"),
      Number(formData.get("contract_value") || 0),
      String(formData.get("next_action") || "") || null,
      String(formData.get("follow_up_date") || "") || null,
      String(formData.get("scope_notes") || "") || null,
    ]
  );
  await query("INSERT INTO audit_events (entity_type, entity_id, action, details) VALUES ('project',$1,'create', $2)", [
    row?.id,
    JSON.stringify({ project_name: formData.get("project_name") }),
  ]);
  revalidatePath("/projects");
  redirect(`/projects/${row?.id}`);
}

export async function updateProjectAction(id: string, formData: FormData): Promise<void> {
  await requireSession();
  await query(
    `UPDATE projects SET project_name=$1, client_name=$2, site_address=$3, stage=$4, contract_value=$5,
       next_action=$6, follow_up_date=$7, scope_notes=$8, updated_at=now() WHERE id=$9`,
    [
      String(formData.get("project_name") || ""),
      String(formData.get("client_name") || "") || null,
      String(formData.get("site_address") || "") || null,
      String(formData.get("stage") || "Live"),
      Number(formData.get("contract_value") || 0),
      String(formData.get("next_action") || "") || null,
      String(formData.get("follow_up_date") || "") || null,
      String(formData.get("scope_notes") || "") || null,
      id,
    ]
  );
  await query("INSERT INTO audit_events (entity_type, entity_id, action) VALUES ('project',$1,'update')", [id]);
  revalidatePath(`/projects/${id}`);
  revalidatePath("/projects");
  redirect(`/projects/${id}`);
}

export async function deleteProjectAction(id: string): Promise<void> {
  const actorEmail = await requireSessionEmail();
  // All 8 record tables, project_contacts/project_suppliers,
  // project_share_links and project_requests are FK'd to projects with
  // ON DELETE CASCADE, so this one delete removes everything dependent too.
  await query("INSERT INTO audit_events (entity_type, entity_id, action, actor) VALUES ('project',$1,'delete',$2)", [
    id,
    actorEmail,
  ]);
  await query("DELETE FROM projects WHERE id=$1", [id]);
  revalidatePath("/projects");
  redirect("/projects");
}

export async function duplicateProjectAction(id: string): Promise<void> {
  await requireSession();
  // ASSUMPTION (SPEC.md: "Duplicate project behavior ... unverified"): copy
  // project fields only, not linked records, per SPEC.md's own proposed default.
  const row = await queryOne<{ id: string }>(
    `INSERT INTO projects (project_name, client_contact_id, client_name, site_address, stage, contract_value, next_action, follow_up_date, scope_notes)
     SELECT project_name || ' (copy)', client_contact_id, client_name, site_address, stage, contract_value, next_action, follow_up_date, scope_notes
     FROM projects WHERE id = $1 RETURNING id`,
    [id]
  );
  revalidatePath("/projects");
  redirect(`/projects/${row?.id}`);
}

// ---- Project records (8 types) ----

function fileField(formData: FormData): File | null {
  const f = formData.get("attachment");
  return f instanceof File && f.size > 0 ? f : null;
}

export async function createRecordAction(typeKey: string, formData: FormData): Promise<void> {
  await requireSession();
  const def = RECORD_TYPES[typeKey];
  if (!def) throw new Error("Unknown record type");
  const projectId = String(formData.get("project_id") || "");
  if (!projectId) throw new Error("Project is required");

  const columns: string[] = ["project_id"];
  const values: unknown[] = [projectId];
  for (const field of def.fields) {
    const raw = formData.get(field.name);
    let value: unknown = raw === null ? null : String(raw);
    if (value === "") value = null;
    if (value === null && field.default !== undefined) value = field.default;
    if (field.required && value === null) throw new Error(`${field.label} is required.`);
    if (field.type === "number" && value !== null) value = Number(value);
    columns.push(field.name);
    values.push(value);
  }

  if (def.hasAttachment) {
    const file = fileField(formData);
    if (file) {
      if (file.size > MAX_ATTACHMENT_BYTES) throw new Error("Attachment exceeds 25 MB limit");
      const buf = Buffer.from(await file.arrayBuffer());
      const mime = file.type || "application/octet-stream";
      // Goes to Vercel Blob, not into the row as bytea — see migration
      // 002_blob_storage.sql. attachment_name/mime are kept for display
      // (link text, Content-Type on download) even though the bytes live
      // in Blob now.
      const url = await uploadToBlob(def.table, file.name, buf, mime);
      columns.push("attachment_name", "attachment_mime", "attachment_url");
      values.push(file.name, mime, url);
    }
  }

  const placeholders = columns.map((_, i) => `$${i + 1}`).join(",");
  const row = await queryOne<{ id: string }>(
    `INSERT INTO ${def.table} (${columns.join(",")}) VALUES (${placeholders}) RETURNING id`,
    values
  );
  await query("INSERT INTO audit_events (entity_type, entity_id, action) VALUES ($1,$2,'create')", [
    def.key,
    row?.id,
  ]);
  revalidatePath(`/projects/${projectId}`);
  redirect(`/projects/${projectId}`);
}

export async function updateRecordAction(
  typeKey: string,
  recordId: string,
  projectId: string,
  formData: FormData
): Promise<void> {
  await requireSession();
  const def = RECORD_TYPES[typeKey];
  if (!def) throw new Error("Unknown record type");

  const sets: string[] = [];
  const values: unknown[] = [];
  let i = 1;
  for (const field of def.fields) {
    const raw = formData.get(field.name);
    let value: unknown = raw === null ? null : String(raw);
    if (value === "") value = null;
    if (value === null && field.default !== undefined) value = field.default;
    if (field.required && value === null) throw new Error(`${field.label} is required.`);
    if (field.type === "number" && value !== null) value = Number(value);
    sets.push(`${field.name} = $${i++}`);
    values.push(value);
  }

  // Only touch attachment columns if a new file was actually chosen — an
  // edit resubmitted without picking a file must keep the existing one.
  if (def.hasAttachment) {
    const file = fileField(formData);
    if (file) {
      if (file.size > MAX_ATTACHMENT_BYTES) throw new Error("Attachment exceeds 25 MB limit");
      const buf = Buffer.from(await file.arrayBuffer());
      const mime = file.type || "application/octet-stream";
      const url = await uploadToBlob(def.table, file.name, buf, mime);
      sets.push(`attachment_name = $${i++}`, `attachment_mime = $${i++}`, `attachment_url = $${i++}`);
      values.push(file.name, mime, url);
    }
  }

  sets.push("updated_at = now()");
  values.push(recordId, projectId);
  await query(
    `UPDATE ${def.table} SET ${sets.join(", ")} WHERE id = $${i++} AND project_id = $${i++}`,
    values
  );
  await query("INSERT INTO audit_events (entity_type, entity_id, action) VALUES ($1,$2,'update')", [
    def.key,
    recordId,
  ]);
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/${GLOBAL_LIST_PATH[typeKey] || typeKey}`);
  redirect(`/projects/${projectId}`);
}

export async function deleteRecordAction(typeKey: string, recordId: string, projectId: string): Promise<void> {
  const actorEmail = await requireSessionEmail();
  const def = RECORD_TYPES[typeKey];
  if (!def) throw new Error("Unknown record type");
  await query(`DELETE FROM ${def.table} WHERE id=$1 AND project_id=$2`, [recordId, projectId]);
  await query("INSERT INTO audit_events (entity_type, entity_id, action, actor) VALUES ($1,$2,'delete',$3)", [
    def.key,
    recordId,
    actorEmail,
  ]);
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/${GLOBAL_LIST_PATH[typeKey] || typeKey}`);
  redirect(`/projects/${projectId}`);
}

export async function updateRecordStatusAction(
  typeKey: string,
  recordId: string,
  projectId: string,
  statusField: string,
  status: string
): Promise<void> {
  await requireSession();
  const def = RECORD_TYPES[typeKey];
  if (!def) throw new Error("Unknown record type");
  if (!def.fields.some((f) => f.name === statusField)) throw new Error("Unknown status field");
  await query(`UPDATE ${def.table} SET ${statusField} = $1, updated_at = now() WHERE id = $2`, [status, recordId]);
  await query("INSERT INTO audit_events (entity_type, entity_id, action, details) VALUES ($1,$2,'status_change',$3)", [
    def.key,
    recordId,
    JSON.stringify({ status }),
  ]);
  revalidatePath(`/projects/${projectId}`);
}

// ---- Contacts & Suppliers ----

export async function createContactAction(formData: FormData): Promise<void> {
  await requireSession();
  await query(
    "INSERT INTO contacts (name, company, role, email, phone, notes) VALUES ($1,$2,$3,$4,$5,$6)",
    [
      String(formData.get("name") || ""),
      String(formData.get("company") || "") || null,
      String(formData.get("role") || "") || null,
      String(formData.get("email") || "") || null,
      String(formData.get("phone") || "") || null,
      String(formData.get("notes") || "") || null,
    ]
  );
  revalidatePath("/contacts");
  redirect("/contacts");
}

export async function updateContactAction(id: string, formData: FormData): Promise<void> {
  await requireSession();
  await query(
    "UPDATE contacts SET name=$1, company=$2, role=$3, email=$4, phone=$5, notes=$6, updated_at=now() WHERE id=$7",
    [
      String(formData.get("name") || ""),
      String(formData.get("company") || "") || null,
      String(formData.get("role") || "") || null,
      String(formData.get("email") || "") || null,
      String(formData.get("phone") || "") || null,
      String(formData.get("notes") || "") || null,
      id,
    ]
  );
  await query("INSERT INTO audit_events (entity_type, entity_id, action) VALUES ('contact',$1,'update')", [id]);
  revalidatePath("/contacts");
  redirect("/contacts");
}

export async function deleteContactAction(id: string): Promise<void> {
  const actorEmail = await requireSessionEmail();
  // project_contacts rows cascade-delete; a project's client_contact_id is
  // set to NULL (not blocked) per the FK's ON DELETE SET NULL.
  await query("DELETE FROM contacts WHERE id=$1", [id]);
  await query("INSERT INTO audit_events (entity_type, entity_id, action, actor) VALUES ('contact',$1,'delete',$2)", [
    id,
    actorEmail,
  ]);
  revalidatePath("/contacts");
  redirect("/contacts");
}

export async function createSupplierAction(formData: FormData): Promise<void> {
  await requireSession();
  await query(
    "INSERT INTO suppliers_trades (company_name, trade_category, contact_person, email, phone, notes) VALUES ($1,$2,$3,$4,$5,$6)",
    [
      String(formData.get("company_name") || ""),
      String(formData.get("trade_category") || "") || null,
      String(formData.get("contact_person") || "") || null,
      String(formData.get("email") || "") || null,
      String(formData.get("phone") || "") || null,
      String(formData.get("notes") || "") || null,
    ]
  );
  revalidatePath("/suppliers");
  redirect("/suppliers");
}

export async function updateSupplierAction(id: string, formData: FormData): Promise<void> {
  await requireSession();
  await query(
    "UPDATE suppliers_trades SET company_name=$1, trade_category=$2, contact_person=$3, email=$4, phone=$5, notes=$6, updated_at=now() WHERE id=$7",
    [
      String(formData.get("company_name") || ""),
      String(formData.get("trade_category") || "") || null,
      String(formData.get("contact_person") || "") || null,
      String(formData.get("email") || "") || null,
      String(formData.get("phone") || "") || null,
      String(formData.get("notes") || "") || null,
      id,
    ]
  );
  await query("INSERT INTO audit_events (entity_type, entity_id, action) VALUES ('supplier',$1,'update')", [id]);
  revalidatePath("/suppliers");
  redirect("/suppliers");
}

export async function deleteSupplierAction(id: string): Promise<void> {
  const actorEmail = await requireSessionEmail();
  // project_suppliers rows cascade-delete per the FK's ON DELETE CASCADE.
  await query("DELETE FROM suppliers_trades WHERE id=$1", [id]);
  await query("INSERT INTO audit_events (entity_type, entity_id, action, actor) VALUES ('supplier',$1,'delete',$2)", [
    id,
    actorEmail,
  ]);
  revalidatePath("/suppliers");
  redirect("/suppliers");
}

// ---- Employees & Timesheet (WRC) ----

export async function createEmployeeAction(formData: FormData): Promise<void> {
  await requireSession();
  await query(
    "INSERT INTO employees (full_name, role, phone, email, active, notes) VALUES ($1,$2,$3,$4,$5,$6)",
    [
      String(formData.get("full_name") || ""),
      String(formData.get("role") || "") || null,
      String(formData.get("phone") || "") || null,
      String(formData.get("email") || "") || null,
      true,
      String(formData.get("notes") || "") || null,
    ]
  );
  revalidatePath("/employees");
  redirect("/employees");
}

export async function updateEmployeeAction(id: string, formData: FormData): Promise<void> {
  await requireSession();
  await query(
    "UPDATE employees SET full_name=$1, role=$2, phone=$3, email=$4, active=$5, notes=$6, updated_at=now() WHERE id=$7",
    [
      String(formData.get("full_name") || ""),
      String(formData.get("role") || "") || null,
      String(formData.get("phone") || "") || null,
      String(formData.get("email") || "") || null,
      formData.get("active") === "on",
      String(formData.get("notes") || "") || null,
      id,
    ]
  );
  await query("INSERT INTO audit_events (entity_type, entity_id, action) VALUES ('employee',$1,'update')", [id]);
  revalidatePath("/employees");
  redirect("/employees");
}

export async function deleteEmployeeAction(id: string): Promise<void> {
  const actorEmail = await requireSessionEmail();
  // timesheet_entries and project_employees rows cascade-delete per their
  // FKs' ON DELETE CASCADE.
  await query("DELETE FROM employees WHERE id=$1", [id]);
  await query("INSERT INTO audit_events (entity_type, entity_id, action, actor) VALUES ('employee',$1,'delete',$2)", [
    id,
    actorEmail,
  ]);
  revalidatePath("/employees");
  redirect("/employees");
}

// Saves one week's worth of hours in a single submit. Each day is its own
// (project, hours) pair per employee - fields are named
// `project__<employeeId>__<YYYY-MM-DD>` and `hours__<employeeId>__<date>` -
// so the same employee can be on a different job on different days of the
// same week. A day with no project chosen, or blank/zero hours, deletes
// any existing row(s) for that (employee, date) rather than storing a
// zero or an orphaned entry, and switching a day's project away from a
// previously-logged one removes that old row (one project per employee
// per day, not a sum across several).
export async function saveTimesheetWeekAction(formData: FormData): Promise<void> {
  await requireSession();
  const cells = new Map<string, { employeeId: string; date: string; projectId: string; hours: number }>();

  for (const [key, rawValue] of formData.entries()) {
    const match = /^(project|hours)__([0-9a-f-]+)__(\d{4}-\d{2}-\d{2})$/.exec(key);
    if (!match) continue;
    const [, field, employeeId, date] = match;
    const cellKey = `${employeeId}__${date}`;
    const cell = cells.get(cellKey) || { employeeId, date, projectId: "", hours: 0 };
    if (field === "project") cell.projectId = String(rawValue).trim();
    else cell.hours = Number(String(rawValue).trim()) || 0;
    cells.set(cellKey, cell);
  }

  for (const cell of cells.values()) {
    // "" isn't a valid uuid literal for Postgres to compare against, so
    // every empty-project cell (i.e. nearly every untouched day) must be
    // normalized to null before it ever reaches a query.
    const projectId = cell.projectId || null;

    // Any other project's row for this employee/day is stale now that
    // this day's single project choice has been (re)set — remove it so a
    // day never ends up attributed to two jobs at once.
    await query(
      "DELETE FROM timesheet_entries WHERE employee_id=$1 AND work_date=$2 AND project_id IS DISTINCT FROM $3",
      [cell.employeeId, cell.date, projectId]
    );
    if (!projectId || cell.hours <= 0) {
      if (projectId) {
        await query("DELETE FROM timesheet_entries WHERE employee_id=$1 AND project_id=$2 AND work_date=$3", [
          cell.employeeId,
          projectId,
          cell.date,
        ]);
      }
      continue;
    }
    await query(
      `INSERT INTO timesheet_entries (employee_id, project_id, work_date, hours_worked)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (employee_id, project_id, work_date)
       DO UPDATE SET hours_worked = $4, updated_at = now()`,
      [cell.employeeId, projectId, cell.date, cell.hours]
    );
  }

  revalidatePath("/employees");
  redirect(`/employees?tab=timesheet&week=${String(formData.get("week_start") || "")}`);
}

// ---- Project <-> Contacts/Suppliers links ----

export async function linkContactToProjectAction(projectId: string, formData: FormData): Promise<void> {
  await requireSession();
  const contactId = String(formData.get("contact_id") || "");
  if (!contactId) throw new Error("Contact is required");
  await query(
    "INSERT INTO project_contacts (project_id, contact_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
    [projectId, contactId]
  );
  revalidatePath(`/projects/${projectId}`);
  redirect(`/projects/${projectId}`);
}

export async function unlinkContactFromProjectAction(projectId: string, contactId: string): Promise<void> {
  await requireSession();
  await query("DELETE FROM project_contacts WHERE project_id=$1 AND contact_id=$2", [projectId, contactId]);
  revalidatePath(`/projects/${projectId}`);
}

export async function linkSupplierToProjectAction(projectId: string, formData: FormData): Promise<void> {
  await requireSession();
  const supplierId = String(formData.get("supplier_id") || "");
  if (!supplierId) throw new Error("Supplier is required");
  await query(
    "INSERT INTO project_suppliers (project_id, supplier_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
    [projectId, supplierId]
  );
  revalidatePath(`/projects/${projectId}`);
  redirect(`/projects/${projectId}`);
}

export async function unlinkSupplierFromProjectAction(projectId: string, supplierId: string): Promise<void> {
  await requireSession();
  await query("DELETE FROM project_suppliers WHERE project_id=$1 AND supplier_id=$2", [projectId, supplierId]);
  revalidatePath(`/projects/${projectId}`);
}

export async function linkEmployeeToProjectAction(projectId: string, formData: FormData): Promise<void> {
  await requireSession();
  const employeeId = String(formData.get("employee_id") || "");
  if (!employeeId) throw new Error("Employee is required");
  await query(
    "INSERT INTO project_employees (project_id, employee_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
    [projectId, employeeId]
  );
  revalidatePath(`/projects/${projectId}`);
  redirect(`/projects/${projectId}`);
}

export async function unlinkEmployeeFromProjectAction(projectId: string, employeeId: string): Promise<void> {
  await requireSession();
  await query("DELETE FROM project_employees WHERE project_id=$1 AND employee_id=$2", [projectId, employeeId]);
  revalidatePath(`/projects/${projectId}`);
}

// Same project_employees link, managed from the Employees roster side
// instead of the project side (stays on /employees rather than redirecting
// to a project).
export async function linkProjectToEmployeeAction(employeeId: string, formData: FormData): Promise<void> {
  await requireSession();
  const projectId = String(formData.get("project_id") || "");
  if (!projectId) throw new Error("Project is required");
  await query(
    "INSERT INTO project_employees (project_id, employee_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
    [projectId, employeeId]
  );
  revalidatePath("/employees");
  redirect("/employees");
}

export async function unlinkProjectFromEmployeeAction(employeeId: string, projectId: string): Promise<void> {
  await requireSession();
  await query("DELETE FROM project_employees WHERE project_id=$1 AND employee_id=$2", [projectId, employeeId]);
  revalidatePath("/employees");
}

// ---- Templates & Branding ----

export async function useTemplateAction(templateId: string, projectId: string): Promise<void> {
  await requireSession();
  const tpl = await queryOne<{ title: string; body: string }>("SELECT title, body FROM templates WHERE id=$1", [
    templateId,
  ]);
  if (!tpl) throw new Error("Template not found");
  await query(
    "INSERT INTO documents (project_id, title, doc_type, notes_content) VALUES ($1,$2,'Other',$3)",
    [projectId, tpl.title, tpl.body]
  );
  revalidatePath(`/projects/${projectId}`);
  redirect(`/projects/${projectId}`);
}

export async function duplicateTemplateAction(templateId: string): Promise<void> {
  await requireSession();
  await query(
    `INSERT INTO templates (title, category, body)
     SELECT title || ' (copy)', category, body FROM templates WHERE id = $1`,
    [templateId]
  );
  revalidatePath("/templates");
}

export async function updateTemplateAction(templateId: string, formData: FormData): Promise<void> {
  await requireSession();
  await query("UPDATE templates SET title=$1, category=$2, body=$3, updated_at=now() WHERE id=$4", [
    String(formData.get("title") || ""),
    String(formData.get("category") || ""),
    String(formData.get("body") || ""),
    templateId,
  ]);
  revalidatePath("/templates");
  redirect("/templates");
}

// ---- Project share links (stakeholders) ----

export async function createShareLinkAction(projectId: string, formData: FormData): Promise<void> {
  const actorEmail = await requireSessionEmail();
  const recipientName = String(formData.get("recipient_name") || "").trim();
  const recipientEmail = String(formData.get("recipient_email") || "").trim();
  if (!recipientName || !recipientEmail) throw new Error("Recipient name and email are required.");
  const label = String(formData.get("label") || "").trim() || recipientName;
  const token = generateShareToken();
  await query(
    "INSERT INTO project_share_links (project_id, token, label, recipient_name, recipient_email) VALUES ($1,$2,$3,$4,$5)",
    [projectId, token, label, recipientName, recipientEmail]
  );
  await query("INSERT INTO audit_events (entity_type, entity_id, action, details, actor) VALUES ('share_link',$1,'create',$2,$3)", [
    projectId,
    JSON.stringify({ label, recipientName, recipientEmail }),
    actorEmail,
  ]);
  revalidatePath(`/projects/${projectId}`);
}

export async function setShareLinkRevokedAction(
  linkId: string,
  projectId: string,
  revoked: boolean
): Promise<void> {
  await requireSession();
  await query("UPDATE project_share_links SET revoked = $1 WHERE id = $2 AND project_id = $3", [
    revoked,
    linkId,
    projectId,
  ]);
  revalidatePath(`/projects/${projectId}`);
}

// Public — authenticated only by possessing a valid, non-revoked token.
// Never takes a project id OR a requester identity from the caller: the
// token alone decides which project the request is filed against, and the
// name/email are always the link's own stored recipient_name/recipient_email
// — there is no field on the public form the visitor can use to override
// who they're submitting as.
export async function submitShareRequestAction(token: string, formData: FormData): Promise<void> {
  const resolved = await resolveShareToken(token);
  if (!resolved) throw new Error("This link is no longer valid.");

  const message = String(formData.get("message") || "").trim();
  if (!message) throw new Error("Message is required.");

  let photoName: string | null = null;
  let photoMime: string | null = null;
  let photoUrl: string | null = null;
  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > MAX_REQUEST_PHOTO_BYTES) throw new Error("Photo exceeds 8 MB limit");
    const buf = Buffer.from(await photo.arrayBuffer());
    photoName = photo.name;
    photoMime = photo.type || "application/octet-stream";
    photoUrl = await uploadToBlob("project_requests", photoName, buf, photoMime);
  }

  const row = await queryOne<{ id: string }>(
    `INSERT INTO project_requests (project_id, share_link_id, requester_name, requester_email, message, photo_name, photo_mime, photo_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [resolved.project.id, resolved.linkId, resolved.recipientName, resolved.recipientEmail, message, photoName, photoMime, photoUrl]
  );
  await query(
    "INSERT INTO audit_events (entity_type, entity_id, action, details, actor) VALUES ('request',$1,'create',$2,$3)",
    [
      row?.id,
      JSON.stringify({ via: "share_link", label: resolved.label }),
      `${resolved.recipientName} <${resolved.recipientEmail}>`,
    ]
  );
  redirect(`/share/${token}?sent=1`);
}

// Owner-side: file a request manually against any project. The requester
// identity is always the logged-in owner's own email — not a field in the
// form, so it can't be changed per submission.
export async function createManualRequestAction(formData: FormData): Promise<void> {
  const actorEmail = await requireSessionEmail();
  const projectId = String(formData.get("project_id") || "");
  const message = String(formData.get("message") || "").trim();
  if (!projectId || !message) throw new Error("Project and message are required.");

  let photoName: string | null = null;
  let photoMime: string | null = null;
  let photoUrl: string | null = null;
  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > MAX_REQUEST_PHOTO_BYTES) throw new Error("Photo exceeds 8 MB limit");
    const buf = Buffer.from(await photo.arrayBuffer());
    photoName = photo.name;
    photoMime = photo.type || "application/octet-stream";
    photoUrl = await uploadToBlob("project_requests", photoName, buf, photoMime);
  }

  const row = await queryOne<{ id: string }>(
    `INSERT INTO project_requests (project_id, requester_name, requester_email, message, photo_name, photo_mime, photo_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [projectId, actorEmail, actorEmail, message, photoName, photoMime, photoUrl]
  );
  await query(
    "INSERT INTO audit_events (entity_type, entity_id, action, details, actor) VALUES ('request',$1,'create',$2,$3)",
    [row?.id, JSON.stringify({ via: "owner" }), actorEmail]
  );
  revalidatePath("/requests");
  redirect("/requests"); // forces the create-request modal closed, matching every other create action
}

export async function setRequestStatusAction(requestId: string, projectId: string, status: string): Promise<void> {
  const actorEmail = await requireSessionEmail();
  await query("UPDATE project_requests SET status = $1 WHERE id = $2", [status, requestId]);
  await query(
    "INSERT INTO audit_events (entity_type, entity_id, action, details, actor) VALUES ('request',$1,'status_change',$2,$3)",
    [requestId, JSON.stringify({ status }), actorEmail]
  );
  revalidatePath("/requests");
  revalidatePath(`/projects/${projectId}`);
}

export async function updateBrandingAction(formData: FormData): Promise<void> {
  await requireSession();
  const name = String(formData.get("company_name") || "H.I.M Construction Ltd");
  const logo = formData.get("logo");
  if (logo instanceof File && logo.size > 0) {
    if (logo.size > MAX_ATTACHMENT_BYTES) throw new Error("Logo exceeds 25 MB limit");
    const buf = Buffer.from(await logo.arrayBuffer());
    const mime = logo.type || "image/png";
    const url = await uploadToBlob("company_branding", logo.name || "logo", buf, mime);
    await query(
      "UPDATE company_branding SET company_name=$1, logo_mime=$2, logo_url=$3, updated_at=now() WHERE id=1",
      [name, mime, url]
    );
  } else {
    await query("UPDATE company_branding SET company_name=$1, updated_at=now() WHERE id=1", [name]);
  }
  revalidatePath("/branding");
  redirect("/branding");
}

// ---- CSV import ----
// Confirms an import previewed via /api/import/preview. `rows` is a JSON
// array of ONLY the rows the preview marked "new" (the client filters out
// duplicates/invalid before submitting) — each `{ data: Record<string,string>, id: string|null }`.
// `data` keys are always from the fixed IMPORT_ENTITIES field list, never
// arbitrary user-supplied column names.
export async function confirmImportAction(entityKey: string, formData: FormData): Promise<void> {
  const actorEmail = await requireSessionEmail();
  const def = IMPORT_ENTITIES[entityKey];
  if (!def) throw new Error("Unknown import entity");

  let rows: { data: Record<string, string>; id: string | null }[] = [];
  try {
    rows = JSON.parse(String(formData.get("rows") || "[]"));
  } catch {
    throw new Error("Malformed import payload");
  }

  let imported = 0;
  for (const row of rows) {
    const columns: string[] = [];
    const values: unknown[] = [];
    if (row.id) {
      columns.push("id");
      values.push(row.id);
    }
    for (const field of def.fields) {
      columns.push(field.key);
      values.push(coerceValue(field, row.data[field.key]));
    }
    const placeholders = columns.map((_, i) => `$${i + 1}`).join(",");
    await query(`INSERT INTO ${def.table} (${columns.join(",")}) VALUES (${placeholders})`, values);
    imported++;
  }

  await query("INSERT INTO audit_events (entity_type, entity_id, action, details, actor) VALUES ($1,NULL,'import',$2,$3)", [
    def.entity,
    JSON.stringify({ imported }),
    actorEmail,
  ]);

  revalidatePath(def.listPath);
  redirect(def.listPath);
}

// ---- Team / accounts ----

export async function createTeamUserAction(formData: FormData): Promise<void> {
  const actorEmail = await requireSessionEmail();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  if (!email || !password) redirect("/team?error=missing_fields");
  let newId: string;
  try {
    newId = await createUserAccount(email, password);
  } catch {
    redirect("/team?error=email_in_use");
  }
  await query("INSERT INTO audit_events (entity_type, entity_id, action, details, actor) VALUES ('user',$1,'create',$2,$3)", [
    newId,
    JSON.stringify({ email }),
    actorEmail,
  ]);
  revalidatePath("/team");
  redirect("/team");
}

export async function deleteTeamUserAction(id: string): Promise<void> {
  const actorEmail = await requireSessionEmail();
  try {
    await deleteUserAccount(id);
  } catch {
    redirect("/team?error=last_account");
  }
  await query("INSERT INTO audit_events (entity_type, entity_id, action, actor) VALUES ('user',$1,'delete',$2)", [
    id,
    actorEmail,
  ]);
  revalidatePath("/team");
  redirect("/team");
}

export async function setOwnPasswordAction(formData: FormData): Promise<void> {
  const userId = await requireSession();
  const actorEmail = await requireSessionEmail();
  const password = String(formData.get("password") || "");
  if (!password || password.length < 6) redirect("/team?error=password_too_short");
  await setOwnPassword(userId, password);
  await query("INSERT INTO audit_events (entity_type, entity_id, action, actor) VALUES ('user',$1,'password_change',$2)", [
    userId,
    actorEmail,
  ]);
  revalidatePath("/team");
  redirect("/team");
}

export async function listTeamUsersForPage(): Promise<{ id: string; email: string; created_at: string }[]> {
  await requireSession();
  return listUsers();
}
