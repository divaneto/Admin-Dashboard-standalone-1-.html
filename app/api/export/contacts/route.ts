import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { query } from "@/lib/db";
import { csvResponse } from "@/lib/exportHelpers";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const rows = await query("SELECT name, company, role, email, phone, notes FROM contacts ORDER BY name");
  return csvResponse(
    rows,
    [
      { key: "name", label: "Name" },
      { key: "company", label: "Company" },
      { key: "role", label: "Role" },
      { key: "email", label: "Email" },
      { key: "phone", label: "Phone" },
      { key: "notes", label: "Notes" },
    ],
    "contacts.csv"
  );
}
