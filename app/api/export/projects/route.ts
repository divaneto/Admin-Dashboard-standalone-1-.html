import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { query } from "@/lib/db";
import { csvResponse } from "@/lib/exportHelpers";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const rows = await query(
    "SELECT project_name, client_name, site_address, stage, contract_value, next_action, follow_up_date FROM projects ORDER BY project_name"
  );
  return csvResponse(
    rows,
    [
      { key: "project_name", label: "Project" },
      { key: "client_name", label: "Client" },
      { key: "site_address", label: "Site address" },
      { key: "stage", label: "Stage" },
      { key: "contract_value", label: "Contract value" },
      { key: "next_action", label: "Next action" },
      { key: "follow_up_date", label: "Follow-up" },
    ],
    "projects.csv"
  );
}
