import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { get } from "@vercel/blob";

// TEMPORARY diagnostic route — removed once the 404 on /api/branding-logo
// for the migrated test logo is root-caused. Never writes anything.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const row = await queryOne<{ logo_url: string | null; logo_mime: string | null; has_data: boolean }>(
    "SELECT logo_url, logo_mime, (logo_data IS NOT NULL) AS has_data FROM company_branding WHERE id=1"
  );
  let blobError: string | null = null;
  let blobOk = false;
  let blobDetails: Record<string, unknown> | null = null;
  if (row?.logo_url) {
    try {
      const result = await get(row.logo_url, { access: "private" });
      blobOk = !!result;
      blobDetails = result
        ? { statusCode: result.statusCode, contentType: result.blob.contentType, size: result.blob.size }
        : null;
    } catch (err) {
      blobError = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    }
  }
  return NextResponse.json({ row, blobOk, blobError, blobDetails });
}
