import { ensureSchema, query } from "@/lib/db";
import { ModalTrigger } from "@/components/Modal";
import {
  createEmployeeAction,
  updateEmployeeAction,
  deleteEmployeeAction,
  saveTimesheetWeekAction,
  linkProjectToEmployeeAction,
  unlinkProjectFromEmployeeAction,
} from "@/lib/actions";
import { DeleteButton } from "@/components/DeleteButton";
import { ImportButton } from "@/components/ImportButton";
import { EmployeeProjectsManager } from "@/components/EmployeeProjectsManager";
import { formatDateIE } from "@/lib/financials";

function EmployeeFields({ defaults }: { defaults?: Record<string, string | boolean> }) {
  const d = defaults || {};
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div><label className="label">Full name</label><input name="full_name" required defaultValue={String(d.full_name ?? "")} className="input" /></div>
      <div><label className="label">Role / trade</label><input name="role" defaultValue={String(d.role ?? "")} className="input" /></div>
      <div><label className="label">Phone</label><input name="phone" defaultValue={String(d.phone ?? "")} className="input" /></div>
      <div><label className="label">Email</label><input name="email" type="email" defaultValue={String(d.email ?? "")} className="input" /></div>
      <div className="flex items-center gap-2 pt-6">
        <input id="active" name="active" type="checkbox" defaultChecked={d.active !== false} className="h-4 w-4" />
        <label htmlFor="active" className="text-sm text-gray-700">Active</label>
      </div>
      <div className="sm:col-span-2"><label className="label">Notes</label><textarea name="notes" rows={3} defaultValue={String(d.notes ?? "")} className="input" /></div>
    </div>
  );
}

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
function shortDayLabel(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  return new Intl.DateTimeFormat("en-IE", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(d);
}

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string; week?: string }>;
}) {
  await ensureSchema();
  const { q = "", tab = "roster", week = "" } = await searchParams;

  const allEmployees = await query<{
    id: string;
    full_name: string;
    role: string | null;
    phone: string | null;
    email: string | null;
    active: boolean;
    notes: string | null;
  }>("SELECT id, full_name, role, phone, email, active, notes FROM employees ORDER BY active DESC, full_name");

  const needle = q.trim().toLowerCase();
  const employees = needle
    ? allEmployees.filter(
        (e) =>
          e.full_name.toLowerCase().includes(needle) ||
          (e.role || "").toLowerCase().includes(needle) ||
          (e.email || "").toLowerCase().includes(needle)
      )
    : allEmployees;

  const allProjects = await query<{ id: string; project_name: string }>(
    "SELECT id, project_name FROM projects ORDER BY project_name"
  );
  const allEmployeeProjectLinks = await query<{ employee_id: string; project_id: string; project_name: string }>(
    `SELECT pe.employee_id, p.id AS project_id, p.project_name
     FROM project_employees pe JOIN projects p ON p.id = pe.project_id
     ORDER BY p.project_name`
  );
  const linkedProjectsByEmployee = new Map<string, { id: string; project_name: string }[]>();
  for (const row of allEmployeeProjectLinks) {
    const list = linkedProjectsByEmployee.get(row.employee_id) || [];
    list.push({ id: row.project_id, project_name: row.project_name });
    linkedProjectsByEmployee.set(row.employee_id, list);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Employees</h1>
          <p className="text-sm text-gray-500">Roster, and weekly hours (WRC) for payslips.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <a href={`?tab=roster`} className={`pill ${tab !== "timesheet" ? "pill-active" : "pill-inactive"}`}>Roster</a>
        <a href={`?tab=timesheet`} className={`pill ${tab === "timesheet" ? "pill-active" : "pill-inactive"}`}>Timesheet / WRC</a>
      </div>

      {tab === "timesheet" ? (
        <TimesheetTab employees={allEmployees.filter((e) => e.active)} week={week} />
      ) : (
        <div className="card">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <form className="mb-0" action="/employees" method="get">
              <input type="hidden" name="tab" value="roster" />
              <input name="q" defaultValue={q} placeholder="Search employees…" className="input max-w-sm" />
            </form>
            <div className="flex flex-wrap gap-2">
              <a href="/api/export/employees" className="btn-secondary">⬇ Export CSV</a>
              <ImportButton entity="employee" label="Import CSV" />
              <ModalTrigger buttonLabel="+ New employee" title="New employee">
                <form action={createEmployeeAction} className="space-y-4">
                  <EmployeeFields />
                  <div className="flex justify-end gap-2 pt-2"><button type="submit" className="btn-primary">Save record</button></div>
                </form>
              </ModalTrigger>
            </div>
          </div>

          {employees.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-gray-500">
              No records / Add a record or try another search.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
                    <th className="py-2">Name</th><th className="py-2">Role</th><th className="py-2">Phone</th><th className="py-2">Email</th><th className="py-2">Status</th><th className="py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((e) => (
                    <tr key={e.id} className="border-b border-gray-100 last:border-0">
                      <td className="py-2 font-medium">{e.full_name}</td>
                      <td className="py-2 text-gray-600">{e.role || "—"}</td>
                      <td className="py-2 text-gray-600">{e.phone || "—"}</td>
                      <td className="py-2 text-gray-600">{e.email || "—"}</td>
                      <td className="py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${e.active ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
                          {e.active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-2 text-right">
                        <div className="flex justify-end gap-2">
                          <ModalTrigger buttonLabel="📁 Projects" buttonClassName="btn-secondary" title={`Projects — ${e.full_name}`}>
                            <EmployeeProjectsManager
                              linkedProjects={linkedProjectsByEmployee.get(e.id) || []}
                              availableProjects={allProjects.filter(
                                (p) => !(linkedProjectsByEmployee.get(e.id) || []).some((lp) => lp.id === p.id)
                              )}
                              linkAction={linkProjectToEmployeeAction.bind(null, e.id)}
                              unlinkAction={unlinkProjectFromEmployeeAction.bind(null, e.id)}
                            />
                          </ModalTrigger>
                          <ModalTrigger buttonLabel="✎ Edit" buttonClassName="btn-secondary" title="Edit employee">
                            <form action={updateEmployeeAction.bind(null, e.id)} className="space-y-4">
                              <EmployeeFields
                                defaults={{
                                  full_name: e.full_name,
                                  role: e.role || "",
                                  phone: e.phone || "",
                                  email: e.email || "",
                                  active: e.active,
                                  notes: e.notes || "",
                                }}
                              />
                              <div className="flex justify-end gap-2 pt-2"><button type="submit" className="btn-primary">Save record</button></div>
                            </form>
                          </ModalTrigger>
                          <DeleteButton
                            action={deleteEmployeeAction.bind(null, e.id)}
                            confirmText={`Delete employee "${e.full_name}"? This also deletes their logged timesheet hours. This cannot be undone.`}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

async function TimesheetTab({
  employees,
  week,
}: {
  employees: { id: string; full_name: string }[];
  week: string;
}) {
  const projects = await query<{ id: string; project_name: string }>(
    "SELECT id, project_name FROM projects ORDER BY project_name"
  );
  const weekStart = mondayOf(week || new Date().toISOString().slice(0, 10));
  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i));
  const prevWeek = addDaysISO(weekStart, -7);
  const nextWeek = addDaysISO(weekStart, 7);

  // Every entry for the week, whichever project it's on — a day's cell
  // now carries its own project, so an employee can be on a different job
  // each day of the same week.
  const entries = await query<{ employee_id: string; project_id: string; work_date: string; hours_worked: string }>(
    "SELECT employee_id, project_id, work_date::text AS work_date, hours_worked FROM timesheet_entries WHERE work_date BETWEEN $1 AND $2",
    [weekStart, weekDates[6]]
  );
  const cellByKey: Record<string, { project_id: string; hours_worked: string }> = {};
  for (const row of entries) {
    // If more than one project was ever logged for the same employee/day
    // (possible before this per-day redesign), the grid can only show one
    // — later rows win, which is fine since this is a rare legacy case.
    cellByKey[`${row.employee_id}__${row.work_date.slice(0, 10)}`] = {
      project_id: row.project_id,
      hours_worked: row.hours_worked,
    };
  }

  // Weekly payslip summary: total hours per employee across ALL projects
  // for this week, not just the one selected above for data entry.
  const weekTotals = await query<{ employee_id: string; total_hours: string }>(
    `SELECT employee_id, SUM(hours_worked)::text AS total_hours
     FROM timesheet_entries WHERE work_date BETWEEN $1 AND $2
     GROUP BY employee_id`,
    [weekStart, weekDates[6]]
  );
  const totalsByEmployee: Record<string, number> = {};
  for (const row of weekTotals) totalsByEmployee[row.employee_id] = Number(row.total_hours);

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div className="text-sm text-gray-600">
            Week of <span className="font-medium">{formatDateIE(weekStart)}</span> – {formatDateIE(weekDates[6])}
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={`?tab=timesheet&week=${prevWeek}`} className="btn-secondary">← Previous week</a>
            <a href={`?tab=timesheet&week=${nextWeek}`} className="btn-secondary">Next week →</a>
            <a href={`/api/export/timesheet?week=${weekStart}`} className="btn-secondary">⬇ Export week</a>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-gray-500">
            Add a project first to log hours against it.
          </div>
        ) : employees.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-gray-500">
            No active employees yet — add one on the Roster tab.
          </div>
        ) : (
          <form action={saveTimesheetWeekAction}>
            <input type="hidden" name="week_start" value={weekStart} />
            <p className="mb-3 text-xs text-gray-500">
              Pick a project for each day worked — the same employee can be on a different job on different days.
              Leave it on "No project" and just enter hours if the job isn't in the CRM yet (or never will be).
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
                    <th className="w-40 min-w-[140px] py-2 pr-2">Employee</th>
                    {weekDates.map((d) => (
                      <th key={d} className="px-1 py-2 text-center">{shortDayLabel(d)}</th>
                    ))}
                    <th className="py-2 pl-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((emp) => {
                    const rowCells = weekDates.map((d) => cellByKey[`${emp.id}__${d}`]);
                    const rowTotal = rowCells.reduce((s, c) => s + (c ? Number(c.hours_worked) : 0), 0);
                    return (
                      <tr key={emp.id} className="border-b border-gray-100 last:border-0">
                        <td className="w-40 min-w-[140px] whitespace-nowrap py-2 pr-2 font-medium">{emp.full_name}</td>
                        {weekDates.map((d, i) => {
                          const cell = rowCells[i];
                          return (
                            <td key={d} className="px-1 py-1.5">
                              <div className="flex flex-col gap-1">
                                <select
                                  name={`project__${emp.id}__${d}`}
                                  defaultValue={cell?.project_id || ""}
                                  className="input w-24 px-1 py-1 text-xs"
                                >
                                  <option value="">No project</option>
                                  {projects.map((p) => (
                                    <option key={p.id} value={p.id}>{p.project_name}</option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  step="0.25"
                                  min="0"
                                  max="24"
                                  name={`hours__${emp.id}__${d}`}
                                  defaultValue={cell ? cell.hours_worked : ""}
                                  className="input w-24 px-1 py-1 text-center text-xs"
                                />
                              </div>
                            </td>
                          );
                        })}
                        <td className="py-2 pl-2 text-right font-medium">{rowTotal || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex justify-end">
              <button type="submit" className="btn-primary">Save week</button>
            </div>
          </form>
        )}
      </div>

      <div className="card">
        <h3 className="mb-2 font-semibold">Weekly payslip summary</h3>
        <p className="mb-3 text-xs text-gray-500">
          Total hours per employee for {formatDateIE(weekStart)} – {formatDateIE(weekDates[6])}, across every project.
        </p>
        {weekTotals.length === 0 ? (
          <p className="text-sm text-gray-500">No hours logged for this week yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100 text-sm">
            {employees
              .filter((emp) => totalsByEmployee[emp.id])
              .map((emp) => (
                <li key={emp.id} className="flex items-center justify-between py-2">
                  <span>{emp.full_name}</span>
                  <span className="font-medium">{totalsByEmployee[emp.id]} hrs</span>
                </li>
              ))}
          </ul>
        )}
      </div>
    </div>
  );
}
