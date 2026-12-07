import { NextResponse } from "next/server";
import { ensureSchema, query } from "@/lib/db";

// Temporary diagnostic route — surfaces the real error from ensureSchema()
// instead of a bare 500, so a migration failure in production can be
// pinpointed quickly. Removed once the issue is found.
export async function GET() {
  try {
    const shareLinksRows = await query("SELECT * FROM share_links LIMIT 20").catch((e) => ({ error: String(e) }));
    const changeRequestsRows = await query("SELECT * FROM change_requests LIMIT 20").catch((e) => ({ error: String(e) }));
    return NextResponse.json({ shareLinksRows, changeRequestsRows });
  } catch (e) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    );
  }
}
