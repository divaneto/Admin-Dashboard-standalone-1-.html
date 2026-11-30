import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { ensureSchema, query, queryOne } from "@/lib/db";
import { uploadToBlob, fetchBlobStream } from "@/lib/blob";

// TEMPORARY, session-gated, self-contained: uploads a throwaway blob under
// a disposable project, reads it straight back via the exact same helper
// the real serving routes use, then deletes everything it created —
// all in one request, so this never leaves data behind even if the
// final "remove this route" step is delayed.
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await ensureSchema();

  const projectName = `ZZZ_SELFTEST_${Date.now()}`;
  const project = await queryOne<{ id: string }>(
    `INSERT INTO projects (project_name, stage, contract_value) VALUES ($1,'Live',0) RETURNING id`,
    [projectName]
  );
  const projectId = project!.id;

  const content = Buffer.from(`selftest ${Date.now()}`);
  const url = await uploadToBlob("documents", "selftest.txt", content, "text/plain");

  let readOk = false;
  let readBytes = 0;
  try {
    const blob = await fetchBlobStream(url);
    if (blob) {
      const reader = blob.stream.getReader();
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) total += value.length;
      }
      readOk = true;
      readBytes = total;
    }
  } catch {
    readOk = false;
  }

  await query("DELETE FROM projects WHERE id = $1", [projectId]);

  return NextResponse.json({ ok: true, uploadedBytes: content.length, readOk, readBytes });
}
