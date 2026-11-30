import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { getSessionUserId } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { toCSV } from "@/lib/csv";
import { RECORD_TYPES, RECORD_TYPE_ORDER } from "@/lib/recordTypes";
import { fetchBlobBuffer } from "@/lib/blob";

// SPEC.md: "export project as ZIP of structured records and authorized
// attachments." Structured data goes in as CSV per record type; each
// attachment recovered from a bytea column goes in as its own real file.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await params;
  const project = await queryOne<Record<string, unknown>>("SELECT * FROM projects WHERE id=$1", [id]);
  if (!project) return new NextResponse("Not found", { status: 404 });

  const zip = new JSZip();
  const slug = String(project.project_name).replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "") || "project";

  zip.file(
    "project.csv",
    toCSV([project], [
      { key: "project_name", label: "Project" },
      { key: "client_name", label: "Client" },
      { key: "site_address", label: "Site address" },
      { key: "stage", label: "Stage" },
      { key: "contract_value", label: "Contract value" },
      { key: "next_action", label: "Next action" },
      { key: "follow_up_date", label: "Follow-up" },
      { key: "scope_notes", label: "Scope notes" },
    ])
  );

  let attachmentCount = 0;
  for (const key of RECORD_TYPE_ORDER) {
    const def = RECORD_TYPES[key];
    const selectCols = def.hasAttachment
      ? "*, attachment_name, attachment_mime, attachment_data"
      : "*";
    const rows = await query<Record<string, unknown>>(
      `SELECT ${selectCols} FROM ${def.table} WHERE project_id=$1 ORDER BY created_at`,
      [id]
    );

    const columns = [
      ...def.fields.filter((f) => f.type !== "file").map((f) => ({ key: f.name, label: f.label })),
      { key: "attachment_name", label: "Attachment" },
      { key: "created_at", label: "Created" },
    ];
    zip.file(`${def.table}.csv`, toCSV(rows, columns));

    if (def.hasAttachment) {
      for (const row of rows) {
        const name = row.attachment_name as string | null;
        let data = row.attachment_data as Buffer | null;
        const url = row.attachment_url as string | null;
        // Bytea rows are pre-migration (served straight from this row);
        // Blob rows have no bytea left, so fetch the file (the store is
        // private, so this goes through the SDK, not a plain fetch()) to
        // bundle it.
        if (!data && url) {
          data = await fetchBlobBuffer(url);
          // null here just skips this one attachment below, not fatal to the export
        }
        if (data && name) {
          attachmentCount++;
          const safeName = `${def.table}/${String(row.id).slice(0, 8)}-${name.replace(/[/\\]/g, "_")}`;
          zip.file(safeName, data);
        }
      }
    }
  }

  zip.file(
    "README.txt",
    `Export of project "${project.project_name}".\r\n` +
      `project.csv has the project's own fields.\r\n` +
      `Each other .csv file is one record type's rows for this project.\r\n` +
      `Attachments (${attachmentCount} recovered) are under a folder per record type.\r\n`
  );

  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="project-${slug}.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}
