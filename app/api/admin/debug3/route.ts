import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { put, get } from "@vercel/blob";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const out: Record<string, unknown> = {};
  try {
    const start = Date.now();
    const blob = await put("debug3/ping.txt", Buffer.from(`ping ${Date.now()}`), {
      access: "private",
      contentType: "text/plain",
      addRandomSuffix: true,
    });
    out.putOk = true;
    out.putMs = Date.now() - start;
    out.url = blob.url;

    const start2 = Date.now();
    const result = await get(blob.url, { access: "private" });
    out.getOk = !!result;
    out.getMs = Date.now() - start2;
    out.getStatus = result?.statusCode;
  } catch (err) {
    out.error = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    out.stack = err instanceof Error ? err.stack : undefined;
  }
  return NextResponse.json(out);
}
