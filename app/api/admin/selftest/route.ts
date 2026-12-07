import { NextResponse } from "next/server";
import { ensureSchema, query } from "@/lib/db";

// Temporary diagnostic route — surfaces the real error from ensureSchema()
// instead of a bare 500, so a migration failure in production can be
// pinpointed quickly. Removed once the issue is found.
export async function GET() {
  try {
    const tables = await query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name`
    );
    const employeesCount = await query("SELECT count(*)::int AS n FROM employees").catch((e) => ({ error: String(e) }));
    const employeesRows = await query("SELECT * FROM employees LIMIT 20").catch((e) => ({ error: String(e) }));
    const sitesCount = await query("SELECT count(*)::int AS n FROM sites").catch((e) => ({ error: String(e) }));
    const sitesRows = await query("SELECT * FROM sites LIMIT 20").catch((e) => ({ error: String(e) }));
    return NextResponse.json({ tables, employeesCount, employeesRows, sitesCount, sitesRows });
  } catch (e) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    );
  }
}
