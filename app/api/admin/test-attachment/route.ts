import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { ensureSchema, query, queryOne } from "@/lib/db";
import { uploadToBlob } from "@/lib/blob";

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

    return NextResponse.json({
      ok: true,
      projectId,
      projectName,
      documentId: doc?.id,
      table: "documents",
      attachmentUrl: url,
    });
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
