import { NextRequest, NextResponse } from "next/server";
import { ensureSchema, queryOne } from "@/lib/db";
import { resolveShareToken } from "@/lib/share";
import { fetchBlobStream } from "@/lib/blob";

// Public, but scoped: only serves a site_photos attachment that belongs to
// the exact project the token resolves to. Site photos are the only
// attachment type exposed to stakeholders — documents, quotations, stage
// payments etc. are never reachable through this route.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string; id: string }> }
) {
  await ensureSchema();
  const { token, id } = await params;
  const resolved = await resolveShareToken(token);
  if (!resolved) return new NextResponse("Not found", { status: 404 });

  const row = await queryOne<{
    attachment_url: string | null;
    attachment_data: Buffer | null;
    attachment_mime: string | null;
    attachment_name: string | null;
  }>(
    "SELECT attachment_url, attachment_data, attachment_mime, attachment_name FROM site_photos WHERE id = $1 AND project_id = $2",
    [id, resolved.project.id]
  );
  if (!row || (!row.attachment_url && !row.attachment_data)) return new NextResponse("Not found", { status: 404 });

  if (row.attachment_url) {
    const blob = await fetchBlobStream(row.attachment_url);
    if (blob) {
      return new NextResponse(blob.stream, {
        headers: {
          "Content-Type": blob.contentType || row.attachment_mime || "application/octet-stream",
          "Content-Disposition": `inline; filename="${(row.attachment_name || "photo").replace(/"/g, "")}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
  }
  if (!row.attachment_data) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(new Uint8Array(row.attachment_data!), {
    headers: {
      "Content-Type": row.attachment_mime || "application/octet-stream",
      "Content-Disposition": `inline; filename="${(row.attachment_name || "photo").replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
