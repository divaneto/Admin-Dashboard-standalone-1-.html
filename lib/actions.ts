"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query, queryOne, ensureSchema } from "./db";
import { RECORD_TYPES, MAX_ATTACHMENT_BYTES } from "./recordTypes";
import { verifyLogin, createSession, destroySession, requireSession } from "./auth";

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
    if (field.type === "number" && value !== null) value = Number(value);
    columns.push(field.name);
    values.push(value);
  }

  if (def.hasAttachment) {
    const file = fileField(formData);
    if (file) {
      if (file.size > MAX_ATTACHMENT_BYTES) throw new Error("Attachment exceeds 25 MB limit");
      const buf = Buffer.from(await file.arrayBuffer());
      columns.push("attachment_name", "attachment_mime", "attachment_data");
      values.push(file.name, file.type || "application/octet-stream", buf);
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

export async function updateBrandingAction(formData: FormData): Promise<void> {
  await requireSession();
  const name = String(formData.get("company_name") || "H.I.M Construction Ltd");
  const logo = formData.get("logo");
  if (logo instanceof File && logo.size > 0) {
    if (logo.size > MAX_ATTACHMENT_BYTES) throw new Error("Logo exceeds 25 MB limit");
    const buf = Buffer.from(await logo.arrayBuffer());
    await query(
      "UPDATE company_branding SET company_name=$1, logo_mime=$2, logo_data=$3, updated_at=now() WHERE id=1",
      [name, logo.type || "image/png", buf]
    );
  } else {
    await query("UPDATE company_branding SET company_name=$1, updated_at=now() WHERE id=1", [name]);
  }
  revalidatePath("/branding");
  redirect("/branding");
}
