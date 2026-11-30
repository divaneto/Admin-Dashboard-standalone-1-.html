import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { RECORD_TYPES } from "@/lib/recordTypes";
import { fetchBlobStream } from "@/lib/blob";

const ALLOWED_TABLES = new Set(Object.values(RECORD_TYPES).map((d) => d.table));

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ table: string; id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  const { table, id } = await params;
  if (!ALLOWED_TABLES.has(table)) return new NextResponse("Not found", { status: 404 });

  const row = await queryOne<{
    attachment_url: string | null;
    attachment_data: Buffer | null;
    attachment_mime: string | null;
    attachment_name: string | null;
  }>(
    `SELECT attachment_url, attachment_data, attachment_mime, attachment_name FROM ${table} WHERE id = $1`,
    [id]
  );
  if (!row || (!row.attachment_url && !row.attachment_data)) return new NextResponse("Not found", { status: 404 });

  // Blob-backed row: stream it from Vercel Blob (the store is private, so
  // this goes through the authenticated get(), not a public redirect).
  // Falls through to the legacy bytea-in-Postgres path below only for rows
  // the backfill hasn't migrated yet, or if the blob fetch itself fails.
  if (row.attachment_url) {
    const blob = await fetchBlobStream(row.attachment_url);
    if (blob) {
      return new NextResponse(blob.stream, {
        headers: {
          "Content-Type": blob.contentType || row.attachment_mime || "application/octet-stream",
          "Content-Disposition": `inline; filename="${(row.attachment_name || "attachment").replace(/"/g, "")}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
  }
  if (!row.attachment_data) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(new Uint8Array(row.attachment_data!), {
    headers: {
      "Content-Type": row.attachment_mime || "application/octet-stream",
      "Content-Disposition": `inline; filename="${(row.attachment_name || "attachment").replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
