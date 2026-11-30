import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { queryOne } from "@/lib/db";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const row = await queryOne<{ logo_url: string | null; logo_data: Buffer | null; logo_mime: string | null }>(
    "SELECT logo_url, logo_data, logo_mime FROM company_branding WHERE id=1"
  );
  if (!row || (!row.logo_url && !row.logo_data)) return new NextResponse("Not found", { status: 404 });
  if (row.logo_url) return NextResponse.redirect(row.logo_url);
  return new NextResponse(new Uint8Array(row.logo_data!), {
    headers: { "Content-Type": row.logo_mime || "image/png", "Cache-Control": "private, no-store" },
  });
}
