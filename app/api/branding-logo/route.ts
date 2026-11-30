import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { fetchBlobStream } from "@/lib/blob";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const row = await queryOne<{ logo_url: string | null; logo_data: Buffer | null; logo_mime: string | null }>(
    "SELECT logo_url, logo_data, logo_mime FROM company_branding WHERE id=1"
  );
  if (!row || (!row.logo_url && !row.logo_data)) return new NextResponse("Not found", { status: 404 });
  if (row.logo_url) {
    const blob = await fetchBlobStream(row.logo_url);
    if (blob) {
      return new NextResponse(blob.stream, {
        headers: {
          "Content-Type": blob.contentType || row.logo_mime || "image/png",
          "Cache-Control": "private, no-store",
        },
      });
    }
  }
  if (!row.logo_data) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(row.logo_data), {
    headers: { "Content-Type": row.logo_mime || "image/png", "Cache-Control": "private, no-store" },
  });
}
