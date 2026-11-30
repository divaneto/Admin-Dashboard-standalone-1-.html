import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { ensureSchema, query, queryOne } from "@/lib/db";
import { uploadToBlob } from "@/lib/blob";

// TEMPORARY, session-gated test harness — see the final report for why
// it keeps reappearing: isolating a build-to-build flake in how a given
// deployment's Blob reads behave. Every row it touches has a
// project_name starting with "ZZZ_TEST_"; "cleanup" refuses anything else.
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
    const url = await uploadToBlob("documents", "blob-migration-test.txt", content, "text/plain");
    const doc = await queryOne<{ id: string }>(
      `INSERT INTO documents (project_id, title, doc_type, attachment_name, attachment_mime, attachment_url)
       VALUES ($1,'Blob migration test document','Other','blob-migration-test.txt','text/plain',$2) RETURNING id`,
      [projectId, url]
    );

    return NextResponse.json({ ok: true, projectId, projectName, documentId: doc?.id, attachmentUrl: url });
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
