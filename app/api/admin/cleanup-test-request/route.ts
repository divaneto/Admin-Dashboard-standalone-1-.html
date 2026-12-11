// TEMPORARY — remove after use. No delete action exists for project_requests
// in the app, so this is a one-off to clean up a ZZZ_TEST_ record created
// while verifying the photo-upload fix. Auth-gated, and scoped tightly to
// the exact test message so it can't touch real requests.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST() {
  await requireSession();
  const rows = await query<{ id: string }>(
    "DELETE FROM project_requests WHERE message = $1 RETURNING id",
    ["ZZZ_TEST_manual_request"]
  );
  return NextResponse.json({ deleted: rows.map((r) => r.id) });
}
