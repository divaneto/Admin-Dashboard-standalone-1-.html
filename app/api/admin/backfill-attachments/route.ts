import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { ensureSchema, query } from "@/lib/db";
import { uploadToBlob } from "@/lib/blob";
import { RECORD_TYPES } from "@/lib/recordTypes";

// One-time (re-runnable) backfill: for every existing row that still has
// bytea attachment data but no Blob URL yet, uploads that bytea to Vercel
// Blob and fills in the *_url column. Idempotent — the WHERE ... IS NULL
// guard means a row already backfilled (or newly created straight on
// Blob) is never re-uploaded. Must be run against BOTH the Preview and
// Production databases separately (they are on separate Neon branches),
// by calling this route on each deployment — it only ever touches
// whichever database that deployment's DATABASE_URL points at.
//
// Session-gated like every other mutating admin action in this app; no
// separate secret, since it exposes nothing a logged-in owner/team member
// couldn't already see (every byte here is already readable to them
// through /api/attachment, /api/request-photo and /api/branding-logo).
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return await runBackfill();
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err), stack: err instanceof Error ? err.stack : undefined },
      { status: 500 }
    );
  }
}

async function runBackfill() {
  await ensureSchema();

  const results: Record<string, number> = {};

  for (const def of Object.values(RECORD_TYPES)) {
    if (!def.hasAttachment) continue;
    const rows = await query<{ id: string; attachment_data: Buffer; attachment_mime: string | null; attachment_name: string | null }>(
      `SELECT id, attachment_data, attachment_mime, attachment_name FROM ${def.table}
       WHERE attachment_data IS NOT NULL AND attachment_url IS NULL`
    );
    let count = 0;
    for (const row of rows) {
      const mime = row.attachment_mime || "application/octet-stream";
      const name = row.attachment_name || `${def.table}-${row.id}`;
      const url = await uploadToBlob(def.table, name, row.attachment_data, mime);
      await query(`UPDATE ${def.table} SET attachment_url = $1 WHERE id = $2`, [url, row.id]);
      count++;
    }
    results[def.table] = count;
  }

  {
    const rows = await query<{ id: string; photo_data: Buffer; photo_mime: string | null; photo_name: string | null }>(
      `SELECT id, photo_data, photo_mime, photo_name FROM project_requests
       WHERE photo_data IS NOT NULL AND photo_url IS NULL`
    );
    let count = 0;
    for (const row of rows) {
      const mime = row.photo_mime || "application/octet-stream";
      const name = row.photo_name || `request-${row.id}`;
      const url = await uploadToBlob("project_requests", name, row.photo_data, mime);
      await query(`UPDATE project_requests SET photo_url = $1 WHERE id = $2`, [url, row.id]);
      count++;
    }
    results["project_requests"] = count;
  }

  {
    const rows = await query<{ id: number; logo_data: Buffer; logo_mime: string | null }>(
      `SELECT id, logo_data, logo_mime FROM company_branding
       WHERE logo_data IS NOT NULL AND logo_url IS NULL`
    );
    let count = 0;
    for (const row of rows) {
      const mime = row.logo_mime || "image/png";
      const url = await uploadToBlob("company_branding", "logo", row.logo_data, mime);
      await query(`UPDATE company_branding SET logo_url = $1 WHERE id = $2`, [url, row.id]);
      count++;
    }
    results["company_branding"] = count;
  }

  return NextResponse.json({ ok: true, results });
}
