// CSV import field schemas. Mirrors the existing CSV export column sets for
// contacts, suppliers and projects so a file exported from this app round-
// trips cleanly. `column` always comes from this fixed, trusted list — never
// pass a user-supplied string through as a SQL identifier.

export type ImportFieldKind = "text" | "number" | "date";

export interface ImportFieldDef {
  key: string;
  label: string;
  kind: ImportFieldKind;
  required?: boolean;
  default?: string;
}

export interface ImportEntityDef {
  entity: string;
  table: string;
  listPath: string;
  fields: ImportFieldDef[];
  dedupeKeys: string[];
}

export const IMPORT_ENTITIES: Record<string, ImportEntityDef> = {
  contact: {
    entity: "contact",
    table: "contacts",
    listPath: "/contacts",
    dedupeKeys: ["name", "email"],
    fields: [
      { key: "name", label: "Name", kind: "text", required: true },
      { key: "company", label: "Company", kind: "text" },
      { key: "role", label: "Role", kind: "text" },
      { key: "email", label: "Email", kind: "text" },
      { key: "phone", label: "Phone", kind: "text" },
      { key: "notes", label: "Notes", kind: "text" },
    ],
  },
  supplier: {
    entity: "supplier",
    table: "suppliers_trades",
    listPath: "/suppliers",
    dedupeKeys: ["company_name"],
    fields: [
      { key: "company_name", label: "Company", kind: "text", required: true },
      { key: "trade_category", label: "Trade", kind: "text" },
      { key: "contact_person", label: "Contact person", kind: "text" },
      { key: "email", label: "Email", kind: "text" },
      { key: "phone", label: "Phone", kind: "text" },
      { key: "notes", label: "Notes", kind: "text" },
    ],
  },
  project: {
    entity: "project",
    table: "projects",
    listPath: "/projects",
    dedupeKeys: ["project_name"],
    fields: [
      { key: "project_name", label: "Project", kind: "text", required: true },
      { key: "client_name", label: "Client", kind: "text" },
      { key: "site_address", label: "Site address", kind: "text" },
      { key: "stage", label: "Stage", kind: "text", default: "Live" },
      { key: "contract_value", label: "Contract value", kind: "number", default: "0" },
      { key: "next_action", label: "Next action", kind: "text" },
      { key: "follow_up_date", label: "Follow-up", kind: "date" },
    ],
  },
  employee: {
    entity: "employee",
    table: "employees",
    listPath: "/employees",
    dedupeKeys: ["full_name", "email"],
    fields: [
      { key: "full_name", label: "Full name", kind: "text", required: true },
      { key: "role", label: "Role", kind: "text" },
      { key: "phone", label: "Phone", kind: "text" },
      { key: "email", label: "Email", kind: "text" },
      { key: "notes", label: "Notes", kind: "text" },
    ],
  },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export function dedupeSignature(def: ImportEntityDef, row: Record<string, string>): string {
  return def.dedupeKeys
    .map((k) => (row[k] || "").trim().toLowerCase())
    .join("|");
}

export function coerceValue(field: ImportFieldDef, raw: string | undefined): string | number | null {
  const value = (raw ?? "").trim();
  if (field.kind === "number") {
    if (value === "") return field.default !== undefined ? Number(field.default) : null;
    const n = Number(value);
    return Number.isFinite(n) ? n : field.default !== undefined ? Number(field.default) : null;
  }
  if (field.kind === "date") {
    return value === "" ? null : value;
  }
  // text
  if (value === "") return field.default ?? null;
  return value;
}
