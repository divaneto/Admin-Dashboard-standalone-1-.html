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
  const entries = await query<{
    employee_id: string;
    project_name: string;
    work_date: string;
    hours_worked: string;
  }>(
    `SELECT t.employee_id, p.project_name, t.work_date::text AS work_date, t.hours_worked
     FROM timesheet_entries t JOIN projects p ON p.id = t.project_id
     WHERE t.work_date BETWEEN $1 AND $2`,
    [weekStart, weekDates[6]]
  );
  const cellByKey: Record<string, { project_name: string; hours_worked: string }> = {};
  for (const row of entries) {
    cellByKey[`${row.employee_id}__${row.work_date.slice(0, 10)}`] = {
      project_name: row.project_name,
      hours_worked: row.hours_worked,
    };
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
      const cell = cellByKey[`${emp.id}__${d}`];
      row[`day${i}`] = cell ? `${cell.hours_worked} hrs – ${cell.project_name}` : "";
      if (cell) total += Number(cell.hours_worked);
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
