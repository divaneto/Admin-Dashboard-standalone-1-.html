import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { query } from "@/lib/db";
import { csvResponse } from "@/lib/exportHelpers";

function mondayOf(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return mondayOf(new Date().toISOString().slice(0, 10));
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}
function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function GET(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  const weekParam = req.nextUrl.searchParams.get("week") || "";
  const weekStart = mondayOf(weekParam || new Date().toISOString().slice(0, 10));
  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i));

  const employees = await query<{ id: string; full_name: string }>(
    "SELECT id, full_name FROM employees WHERE active ORDER BY full_name"
  );
  // Hours only — which project each day was worked on stays out of this
  // export on purpose.
  const entries = await query<{ employee_id: string; work_date: string; hours_worked: string }>(
    "SELECT employee_id, work_date::text AS work_date, hours_worked FROM timesheet_entries WHERE work_date BETWEEN $1 AND $2",
    [weekStart, weekDates[6]]
  );
  const hoursByCell: Record<string, string> = {};
  for (const row of entries) {
    hoursByCell[`${row.employee_id}__${row.work_date.slice(0, 10)}`] = row.hours_worked;
  }

  const dayLabels = weekDates.map((d) =>
    new Intl.DateTimeFormat("en-IE", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
      new Date(d + "T00:00:00Z")
    )
  );

  const rows = employees.map((emp) => {
    const row: Record<string, unknown> = { full_name: emp.full_name };
    let total = 0;
    weekDates.forEach((d, i) => {
      const hours = hoursByCell[`${emp.id}__${d}`];
      row[`day${i}`] = hours || "";
      if (hours) total += Number(hours);
    });
    row.total = total;
    return row;
  });

  const columns = [
    { key: "full_name", label: "Employee" },
    ...dayLabels.map((label, i) => ({ key: `day${i}`, label })),
    { key: "total", label: "Total hours" },
  ];

  return csvResponse(rows, columns, `timesheet_${weekStart}.csv`);
}
