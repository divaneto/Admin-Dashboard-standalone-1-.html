import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { query } from "@/lib/db";
import { csvResponse } from "@/lib/exportHelpers";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const rows = await query("SELECT title, category, body FROM templates ORDER BY title");
  return csvResponse(
    rows,
    [
      { key: "title", label: "Title" },
      { key: "category", label: "Category" },
      { key: "body", label: "Body" },
    ],
    "templates.csv"
  );
}
