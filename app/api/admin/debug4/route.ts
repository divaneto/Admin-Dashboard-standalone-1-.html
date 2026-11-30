import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { get } from "@vercel/blob";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const url =
    "https://2xwlqbwhdappfiaf.private.blob.vercel-storage.com/quotations/test-quote-EnkVfK40kbslHRW8Oz7KtwrsrXVa7r.txt";

  const out: Record<string, unknown> = {};
  try {
    const cached = await get(url, { access: "private" });
    out.withCacheDefault = { ok: !!cached, status: cached?.statusCode };
  } catch (err) {
    out.withCacheDefaultError = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  }
  try {
    const uncached = await get(url, { access: "private", useCache: false });
    out.withCacheFalse = { ok: !!uncached, status: uncached?.statusCode };
  } catch (err) {
    out.withCacheFalseError = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  }
  return NextResponse.json(out);
}
