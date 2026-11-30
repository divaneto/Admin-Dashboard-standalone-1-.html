import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { fetchBlobStream } from "@/lib/blob";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  const { id } = await params;
  const row = await queryOne<{
    photo_url: string | null;
    photo_data: Buffer | null;
    photo_mime: string | null;
    photo_name: string | null;
  }>(
    "SELECT photo_url, photo_data, photo_mime, photo_name FROM project_requests WHERE id = $1",
    [id]
  );
  if (!row || (!row.photo_url && !row.photo_data)) return new NextResponse("Not found", { status: 404 });

  if (row.photo_url) {
    const blob = await fetchBlobStream(row.photo_url);
    if (blob) {
      return new NextResponse(blob.stream, {
        headers: {
          "Content-Type": blob.contentType || row.photo_mime || "application/octet-stream",
          "Content-Disposition": `inline; filename="${(row.photo_name || "photo").replace(/"/g, "")}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
  }
  if (!row.photo_data) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(new Uint8Array(row.photo_data!), {
    headers: {
      "Content-Type": row.photo_mime || "application/octet-stream",
      "Content-Disposition": `inline; filename="${(row.photo_name || "photo").replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
