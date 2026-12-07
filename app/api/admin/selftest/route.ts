import { NextResponse } from "next/server";
import { ensureSchema, query } from "@/lib/db";

// Temporary diagnostic route — surfaces the real error from ensureSchema()
// instead of a bare 500, so a migration failure in production can be
// pinpointed quickly. Removed once the issue is found.
export async function GET() {
  try {
    const existing = await query(
      `SELECT column_name, data_type, udt_name FROM information_schema.columns WHERE table_name = 'employees' ORDER BY ordinal_position`
    );
    const constraints = await query(
      `SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = 'employees'::regclass`
    ).catch((e) => [{ error: e instanceof Error ? e.message : String(e) }]);
    return NextResponse.json({ existingEmployeesColumns: existing, constraints });
  } catch (e) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    );
  }
}
