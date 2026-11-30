import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { query } from "@/lib/db";
import { csvResponse } from "@/lib/exportHelpers";
import { RECORD_TYPES } from "@/lib/recordTypes";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ type: string }> }) {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const { type } = await params;
  const def = RECORD_TYPES[type];
  if (!def) return new NextResponse("Not found", { status: 404 });

  const rows = await query(
    `SELECT r.*, p.project_name FROM ${def.table} r JOIN projects p ON p.id = r.project_id ORDER BY r.created_at DESC`
  );
  const columns = [
    { key: "project_name", label: "Project" },
    ...def.fields.filter((f) => f.type !== "file").map((f) => ({ key: f.name, label: f.label })),
    { key: "created_at", label: "Created" },
  ];
  return csvResponse(rows, columns, `${def.table}.csv`);
}
