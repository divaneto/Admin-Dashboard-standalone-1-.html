import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { query } from "@/lib/db";
import { csvResponse } from "@/lib/exportHelpers";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const rows = await query(
    "SELECT company_name, trade_category, contact_person, email, phone, notes FROM suppliers_trades ORDER BY company_name"
  );
  return csvResponse(
    rows,
    [
      { key: "company_name", label: "Company" },
      { key: "trade_category", label: "Trade" },
      { key: "contact_person", label: "Contact person" },
      { key: "email", label: "Email" },
      { key: "phone", label: "Phone" },
      { key: "notes", label: "Notes" },
    ],
    "suppliers.csv"
  );
}
