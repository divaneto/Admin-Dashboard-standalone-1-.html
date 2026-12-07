import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { query } from "@/lib/db";
import { csvResponse } from "@/lib/exportHelpers";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const rows = await query(
    "SELECT full_name, role, phone, email, active, notes FROM employees ORDER BY full_name"
  );
  return csvResponse(
    rows,
    [
      { key: "full_name", label: "Full name" },
      { key: "role", label: "Role" },
      { key: "phone", label: "Phone" },
      { key: "email", label: "Email" },
      { key: "active", label: "Active" },
      { key: "notes", label: "Notes" },
    ],
    "employees.csv"
  );
}
