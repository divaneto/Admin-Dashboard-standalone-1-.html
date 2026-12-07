import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";

// Temporary diagnostic route — surfaces the real error from ensureSchema()
// instead of a bare 500, so a migration failure in production can be
// pinpointed quickly. Removed once the issue is found.
export async function GET() {
  try {
    await ensureSchema();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : String(e), stack: e instanceof Error ? e.stack : null },
      { status: 500 }
    );
  }
}
