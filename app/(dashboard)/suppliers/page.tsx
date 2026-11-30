import { ensureSchema, query } from "@/lib/db";
import { ModalTrigger } from "@/components/Modal";
import { createSupplierAction, updateSupplierAction, deleteSupplierAction } from "@/lib/actions";
import { DeleteButton } from "@/components/DeleteButton";
import { ImportButton } from "@/components/ImportButton";

function SupplierFields({ defaults }: { defaults?: Record<string, string> }) {
  const d = defaults || {};
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div><label className="label">Company / trading name</label><input name="company_name" required defaultValue={d.company_name} className="input" /></div>
      <div><label className="label">Trade / supplier category</label><input name="trade_category" defaultValue={d.trade_category} className="input" /></div>
      <div><label className="label">Contact person</label><input name="contact_person" defaultValue={d.contact_person} className="input" /></div>
      <div><label className="label">Email</label><input name="email" type="email" defaultValue={d.email} className="input" /></div>
      <div><label className="label">Phone</label><input name="phone" defaultValue={d.phone} className="input" /></div>
      <div className="sm:col-span-2"><label className="label">Supplier notes</label><textarea name="notes" rows={3} defaultValue={d.notes} className="input" /></div>
    </div>
  );
}

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await ensureSchema();
  const { q = "" } = await searchParams;
  const allSuppliers = await query<{
    id: string;
    company_name: string;
    trade_category: string | null;
    contact_person: string | null;
    email: string | null;
    phone: string | null;
    notes: string | null;
  }>("SELECT id, company_name, trade_category, contact_person, email, phone, notes FROM suppliers_trades ORDER BY company_name");

  const needle = q.trim().toLowerCase();
  const suppliers = needle
    ? allSuppliers.filter(
        (s) =>
          s.company_name.toLowerCase().includes(needle) ||
          (s.trade_category || "").toLowerCase().includes(needle) ||
          (s.contact_person || "").toLowerCase().includes(needle)
      )
    : allSuppliers;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Suppliers & trades</h1>
          <p className="text-sm text-gray-500">Search and update suppliers & trades.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/export/suppliers" className="btn-secondary">⬇ Export CSV</a>
          <ImportButton entity="supplier" label="Import CSV" />
          <ModalTrigger buttonLabel="+ New subcontractor / supplier" title="New subcontractor / supplier">
            <form action={createSupplierAction} className="space-y-4">
              <SupplierFields />
              <div className="flex justify-end gap-2 pt-2"><button type="submit" className="btn-primary">Save record</button></div>
            </form>
          </ModalTrigger>
        </div>
      </div>
      <div className="card">
        <form className="mb-4" action="/suppliers" method="get">
          <input name="q" defaultValue={q} placeholder="Search suppliers & trades…" className="input max-w-sm" />
        </form>
        {suppliers.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-gray-500">
            No records / Add a record or try another search.
          </div>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
                <th className="py-2">Company</th><th className="py-2">Trade</th><th className="py-2">Contact</th><th className="py-2">Email</th><th className="py-2">Phone</th><th className="py-2"></th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.id} className="border-b border-gray-100 last:border-0">
                  <td className="py-2 font-medium">{s.company_name}</td>
                  <td className="py-2 text-gray-600">{s.trade_category || "—"}</td>
                  <td className="py-2 text-gray-600">{s.contact_person || "—"}</td>
                  <td className="py-2 text-gray-600">{s.email || "—"}</td>
                  <td className="py-2 text-gray-600">{s.phone || "—"}</td>
                  <td className="py-2 text-right">
                    <div className="flex justify-end gap-2">
                      <ModalTrigger buttonLabel="✎ Edit" buttonClassName="btn-secondary" title="Edit subcontractor / supplier">
                        <form action={updateSupplierAction.bind(null, s.id)} className="space-y-4">
                          <SupplierFields
                            defaults={{
                              company_name: s.company_name,
                              trade_category: s.trade_category || "",
                              contact_person: s.contact_person || "",
                              email: s.email || "",
                              phone: s.phone || "",
                              notes: s.notes || "",
                            }}
                          />
                          <div className="flex justify-end gap-2 pt-2"><button type="submit" className="btn-primary">Save record</button></div>
                        </form>
                      </ModalTrigger>
                      <DeleteButton
                        action={deleteSupplierAction.bind(null, s.id)}
                        confirmText={`Delete supplier "${s.company_name}"? This cannot be undone.`}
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
    </div>
  );
}
