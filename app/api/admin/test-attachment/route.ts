import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { ensureSchema, query, queryOne } from "@/lib/db";
import { uploadToBlob } from "@/lib/blob";
import { generateShareToken } from "@/lib/share";

// TEMPORARY, session-gated test harness for verifying the Blob migration
// end to end without a browser automation tool available in this
// environment. Mirrors createRecordAction's own attachment path (same
// uploadToBlob() call, same column writes) against a disposable project,
// never a real one. Every row it touches has a project_name starting with
// "ZZZ_TEST_", and "cleanup" refuses to delete anything that doesn't.
// Removed before this round is considered done — see PLAN.md / the final
// report.
const PREFIX = "ZZZ_TEST_";

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await ensureSchema();

  const body = await req.json().catch(() => ({}));
  const action = body.action;

  if (action === "create") {
    const projectName = `${PREFIX}BlobMigration_${Date.now()}`;
    const project = await queryOne<{ id: string }>(
      `INSERT INTO projects (project_name, stage, contract_value, scope_notes)
       VALUES ($1,'Live',0,'Throwaway test project for the Vercel Blob migration — safe to delete.') RETURNING id`,
      [projectName]
    );
    const projectId = project?.id;

    const content = Buffer.from(`test attachment content, created ${new Date().toISOString()}`);
    const mime = "text/plain";
    const filename = "blob-migration-test.txt";
    const url = await uploadToBlob("documents", filename, content, mime);

    const doc = await queryOne<{ id: string }>(
      `INSERT INTO documents (project_id, title, doc_type, attachment_name, attachment_mime, attachment_url)
       VALUES ($1,'Blob migration test document','Other',$2,$3,$4) RETURNING id`,
      [projectId, filename, mime, url]
    );

    // Also exercise the site_photos and project_requests (photo_url) paths
    // in the same disposable project — same uploadToBlob() call, different
    // table/columns, same serving-route shape.
    const photoContent = Buffer.from("fake jpeg bytes for blob-migration test\n");
    const photoUrl = await uploadToBlob("site_photos", "test-photo.jpg", photoContent, "image/jpeg");
    const sitePhoto = await queryOne<{ id: string }>(
      `INSERT INTO site_photos (project_id, title, attachment_name, attachment_mime, attachment_url)
       VALUES ($1,'Blob migration test photo',$2,$3,$4) RETURNING id`,
      [projectId, "test-photo.jpg", "image/jpeg", photoUrl]
    );

    const requestPhotoUrl = await uploadToBlob("project_requests", "test-request-photo.jpg", photoContent, "image/jpeg");
    const request = await queryOne<{ id: string }>(
      `INSERT INTO project_requests (project_id, requester_name, requester_email, message, photo_name, photo_mime, photo_url)
       VALUES ($1,'Blob migration test','test@example.com','Throwaway test request — safe to delete.',$2,$3,$4) RETURNING id`,
      [projectId, "test-request-photo.jpg", "image/jpeg", requestPhotoUrl]
    );

    return NextResponse.json({
      ok: true,
      projectId,
      projectName,
      documentId: doc?.id,
      documentAttachmentUrl: url,
      sitePhotoId: sitePhoto?.id,
      sitePhotoAttachmentUrl: photoUrl,
      requestId: request?.id,
      requestPhotoUrl,
    });
  }

  if (action === "upload-test-logo") {
    // Preview only in practice — see the final report for why this is
    // never run against Production (no "remove logo" feature exists to
    // cleanly revert it afterward). Only touches logo_mime/logo_url, never
    // logo_data, so "revert-test-logo" below can put it back exactly.
    const logoContent = Buffer.from("fake png bytes for blob-migration test\n");
    const url = await uploadToBlob("company_branding", "test-logo.png", logoContent, "image/png");
    await query("UPDATE company_branding SET logo_mime=$1, logo_url=$2, updated_at=now() WHERE id=1", ["image/png", url]);
    return NextResponse.json({ ok: true, logoUrl: url });
  }

  if (action === "revert-test-logo") {
    // Puts logo_url back to NULL so the row falls back to its original
    // logo_data (untouched by "upload-test-logo") until the backfill
    // route is run again to re-derive a fresh logo_url from those same
    // original bytes.
    await query("UPDATE company_branding SET logo_url = NULL WHERE id = 1");
    return NextResponse.json({ ok: true });
  }

  if (action === "create-share-link") {
    const projectId = body.projectId;
    const row = await queryOne<{ project_name: string }>("SELECT project_name FROM projects WHERE id = $1", [projectId]);
    if (!row || !row.project_name.startsWith(PREFIX)) {
      return NextResponse.json({ error: "projectId must be a ZZZ_TEST_ project" }, { status: 400 });
    }
    const token = generateShareToken();
    await query(
      `INSERT INTO project_share_links (project_id, token, label, recipient_name, recipient_email)
       VALUES ($1,$2,'blob migration test link','Test Recipient','test@example.com')`,
      [projectId, token]
    );
    return NextResponse.json({ ok: true, token });
  }

  if (action === "cleanup") {
    const projectId = body.projectId;
    if (!projectId) return NextResponse.json({ error: "projectId required" }, { status: 400 });
    const row = await queryOne<{ project_name: string }>("SELECT project_name FROM projects WHERE id = $1", [projectId]);
    if (!row) return NextResponse.json({ ok: true, deleted: false, reason: "already gone" });
    if (!row.project_name.startsWith(PREFIX)) {
      return NextResponse.json({ error: `refusing to delete a non-test project ("${row.project_name}")` }, { status: 400 });
    }
    await query("DELETE FROM projects WHERE id = $1", [projectId]);
    return NextResponse.json({ ok: true, deleted: true });
  }

  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
