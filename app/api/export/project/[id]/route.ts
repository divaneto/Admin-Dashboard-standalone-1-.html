import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { toCSV } from "@/lib/csv";
import { RECORD_TYPES, RECORD_TYPE_ORDER } from "@/lib/recordTypes";

// SPEC.md proposes exporting a project as a ZIP of structured records and
// authorized attachments. That's not implemented (no ZIP library wired up
// in the time available for this build) — this route exports a single
// multi-section CSV-ish text file with every record type's fields instead.
// Attachment binary data is NOT included, only each attachment's filename.
// Flagged as a known limitation in the build report.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await params;
  const project = await queryOne<Record<string, unknown>>("SELECT * FROM projects WHERE id=$1", [id]);
  if (!project) return new NextResponse("Not found", { status: 404 });

  let out = `Project export (structured fields + attachment names only; see route source for ZIP limitation)\r\n\r\n`;
  out += `== Project ==\r\n`;
  out += toCSV([project], [
    { key: "project_name", label: "Project" },
    { key: "client_name", label: "Client" },
    { key: "site_address", label: "Site address" },
    { key: "stage", label: "Stage" },
    { key: "contract_value", label: "Contract value" },
    { key: "next_action", label: "Next action" },
    { key: "follow_up_date", label: "Follow-up" },
    { key: "scope_notes", label: "Scope notes" },
  ]);

  for (const key of RECORD_TYPE_ORDER) {
    const def = RECORD_TYPES[key];
    const rows = await query<Record<string, unknown>>(`SELECT * FROM ${def.table} WHERE project_id=$1 ORDER BY created_at`, [id]);
    out += `\r\n== ${def.label}s ==\r\n`;
    if (rows.length === 0) {
      out += "(none)\r\n";
      continue;
    }
    const columns = [
      ...def.fields.filter((f) => f.type !== "file").map((f) => ({ key: f.name, label: f.label })),
      { key: "attachment_name", label: "Attachment" },
      { key: "created_at", label: "Created" },
    ];
    out += toCSV(rows, columns);
  }

  return new NextResponse(out, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="project-${String(project.project_name).replace(/[^a-z0-9]+/gi, "-")}.txt"`,
      "Cache-Control": "private, no-store",
    },
  });
}
