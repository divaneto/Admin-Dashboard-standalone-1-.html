import { NextResponse } from "next/server";
import { toCSV } from "./csv";

export function csvResponse(
  rows: Record<string, unknown>[],
  columns: { key: string; label: string }[],
  filename: string
): NextResponse {
  const csv = toCSV(rows, columns);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
