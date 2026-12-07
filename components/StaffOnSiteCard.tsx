type EmployeeRow = { id: string; full_name: string; role: string | null; phone: string | null };
type SupplierRow = { id: string; company_name: string; trade_category: string | null; email: string | null; phone: string | null };

export function StaffOnSiteCard({
  linkedEmployees,
  availableEmployees,
  linkedSuppliers,
  availableSuppliers,
  linkEmployeeAction,
  unlinkEmployeeAction,
  linkSupplierAction,
  unlinkSupplierAction,
}: {
  linkedEmployees: EmployeeRow[];
  availableEmployees: EmployeeRow[];
  linkedSuppliers: SupplierRow[];
  availableSuppliers: SupplierRow[];
  linkEmployeeAction: (formData: FormData) => void | Promise<void>;
  unlinkEmployeeAction: (employeeId: string) => void | Promise<void>;
  linkSupplierAction: (formData: FormData) => void | Promise<void>;
  unlinkSupplierAction: (supplierId: string) => void | Promise<void>;
}) {
  return (
    <div className="card">
      <h2 className="mb-3 font-semibold">Staff on site</h2>
      <p className="mb-4 text-xs text-gray-500">
        Company employees and subcontractors staffed on this project. The same employee or subcontractor can be
        linked to more than one project.
      </p>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <div className="mb-2 text-sm font-semibold">Company employees</div>
          {availableEmployees.length > 0 ? (
            <form action={linkEmployeeAction} className="mb-3 flex gap-2">
              <select name="employee_id" className="input flex-1" required defaultValue="">
                <option value="" disabled>
                  Choose an employee…
                </option>
                {availableEmployees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.full_name}
                    {e.role ? ` (${e.role})` : ""}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn-secondary whitespace-nowrap">
                + Link employee
              </button>
            </form>
          ) : (
            <p className="mb-3 text-xs text-gray-400">
              {linkedEmployees.length > 0 ? "All employees are already linked." : "No employees yet — add one on the Employees page."}
            </p>
          )}
          {linkedEmployees.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-300 p-4 text-center text-xs text-gray-500">
              No employees linked yet.
            </div>
          ) : (
            <ul className="space-y-2">
              {linkedEmployees.map((e) => (
                <li
                  key={e.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium">{e.full_name}</div>
                    <div className="truncate text-xs text-gray-500">{[e.role, e.phone].filter(Boolean).join(" · ") || "—"}</div>
                  </div>
                  <form action={unlinkEmployeeAction.bind(null, e.id)}>
                    <button type="submit" className="btn-secondary flex-none text-xs">
                      Unlink
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <div className="mb-2 text-sm font-semibold">Subcontractors</div>
          {availableSuppliers.length > 0 ? (
            <form action={linkSupplierAction} className="mb-3 flex gap-2">
              <select name="supplier_id" className="input flex-1" required defaultValue="">
                <option value="" disabled>
                  Choose a supplier…
                </option>
                {availableSuppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.company_name}
                    {s.trade_category ? ` (${s.trade_category})` : ""}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn-secondary whitespace-nowrap">
                + Link subcontractor
              </button>
            </form>
          ) : (
            <p className="mb-3 text-xs text-gray-400">
              {linkedSuppliers.length > 0
                ? "All suppliers are already linked."
                : "No suppliers yet — add one on the Suppliers & trades page."}
            </p>
          )}
          {linkedSuppliers.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-300 p-4 text-center text-xs text-gray-500">
              No subcontractors linked yet.
            </div>
          ) : (
            <ul className="space-y-2">
              {linkedSuppliers.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium">{s.company_name}</div>
                    <div className="truncate text-xs text-gray-500">
                      {[s.trade_category, s.email, s.phone].filter(Boolean).join(" · ") || "—"}
                    </div>
                  </div>
                  <form action={unlinkSupplierAction.bind(null, s.id)}>
                    <button type="submit" className="btn-secondary flex-none text-xs">
                      Unlink
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
