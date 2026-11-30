import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { get } from "@vercel/blob";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const row = await queryOne<{ logo_url: string | null; logo_mime: string | null; has_data: boolean }>(
    "SELECT logo_url, logo_mime, (logo_data IS NOT NULL) AS has_data FROM company_branding WHERE id=1"
  );
  const attempts: Record<string, unknown>[] = [];
  if (row?.logo_url) {
    for (let i = 0; i < 3; i++) {
      try {
        const start = Date.now();
        const result = await get(row.logo_url, { access: "private" });
        attempts.push({
          i,
          ms: Date.now() - start,
          ok: !!result,
          statusCode: result?.statusCode,
          contentType: result?.blob?.contentType,
          size: result?.blob?.size,
        });
      } catch (err) {
        attempts.push({ i, error: err instanceof Error ? `${err.name}: ${err.message}` : String(err) });
      }
    }
  }
  return NextResponse.json({ row, attempts, env: { hasToken: !!process.env.BLOB_READ_WRITE_TOKEN, storeId: process.env.BLOB_STORE_ID } });
}
