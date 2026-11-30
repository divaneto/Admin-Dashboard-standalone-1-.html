import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { query } from "@/lib/db";
import { parseCSV } from "@/lib/csv";
import { IMPORT_ENTITIES, dedupeSignature, isValidUuid } from "@/lib/importConfig";

export interface PreviewRow {
  data: Record<string, string>;
  id: string | null;
  status: "new" | "duplicate" | "invalid";
  reason?: string;
}

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const entityKey = body?.entity;
  const csv = body?.csv;
  const def = entityKey ? IMPORT_ENTITIES[entityKey] : null;
  if (!def || typeof csv !== "string") {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const table = parseCSV(csv);
  if (table.length === 0) {
    return NextResponse.json({ error: "Empty file" }, { status: 400 });
  }
  const header = table[0].map((h) => h.trim().toLowerCase());
  const bodyRows = table.slice(1);

  // Map each field by its export label OR its raw key, case-insensitively.
  const colIndex: Record<string, number> = {};
  for (const field of def.fields) {
    let idx = header.indexOf(field.label.toLowerCase());
    if (idx === -1) idx = header.indexOf(field.key.toLowerCase());
    if (idx !== -1) colIndex[field.key] = idx;
  }
  const idColIdx = header.indexOf("id");

  // Existing rows in the DB, for dedupe + id-collision checks.
  const dedupeCols = Array.from(new Set(def.dedupeKeys)).join(", ");
  const existingRows = await query<Record<string, string>>(`SELECT id, ${dedupeCols} FROM ${def.table}`);
  const existingSignatures = new Set(existingRows.map((r) => dedupeSignature(def, r)));
  const existingIds = new Set(existingRows.map((r) => String(r.id)));
  const seenInFile = new Set<string>();

  const rows: PreviewRow[] = [];
  for (const raw of bodyRows) {
    const data: Record<string, string> = {};
    for (const field of def.fields) {
      const idx = colIndex[field.key];
      data[field.key] = idx !== undefined ? (raw[idx] ?? "") : "";
    }

    let idPreserved: string | null = null;
    if (idColIdx !== -1) {
      const rawId = (raw[idColIdx] || "").trim();
      if (rawId && isValidUuid(rawId) && !existingIds.has(rawId)) {
        idPreserved = rawId;
      }
    }

    const missing = def.fields.filter((f) => f.required && !data[f.key]?.trim());
    if (missing.length > 0) {
      rows.push({ data, id: idPreserved, status: "invalid", reason: `Missing required field: ${missing.map((f) => f.label).join(", ")}` });
      continue;
    }

    const sig = dedupeSignature(def, data);
    if (existingSignatures.has(sig) || seenInFile.has(sig)) {
      rows.push({ data, id: idPreserved, status: "duplicate", reason: "Matches an existing record" });
      continue;
    }
    seenInFile.add(sig);
    rows.push({ data, id: idPreserved, status: "new" });
  }

  const counts = {
    total: rows.length,
    new: rows.filter((r) => r.status === "new").length,
    duplicate: rows.filter((r) => r.status === "duplicate").length,
    invalid: rows.filter((r) => r.status === "invalid").length,
  };

  return NextResponse.json({ entity: entityKey, fields: def.fields, rows, counts });
}
