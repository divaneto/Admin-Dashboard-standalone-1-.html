type ContactRow = { id: string; name: string; company: string | null; email: string | null; phone: string | null };
type SupplierRow = { id: string; company_name: string; trade_category: string | null; email: string | null; phone: string | null };

export function PeopleCard({
  projectId,
  linkedContacts,
  availableContacts,
  linkedSuppliers,
  availableSuppliers,
  linkContactAction,
  unlinkContactAction,
  linkSupplierAction,
  unlinkSupplierAction,
}: {
  projectId: string;
  linkedContacts: ContactRow[];
  availableContacts: ContactRow[];
  linkedSuppliers: SupplierRow[];
  availableSuppliers: SupplierRow[];
  linkContactAction: (formData: FormData) => void | Promise<void>;
  unlinkContactAction: (contactId: string) => void | Promise<void>;
  linkSupplierAction: (formData: FormData) => void | Promise<void>;
  unlinkSupplierAction: (supplierId: string) => void | Promise<void>;
}) {
  return (
    <div className="card">
      <h2 className="mb-3 font-semibold">People</h2>
      <p className="mb-4 text-xs text-gray-500">
        Link existing contacts and suppliers &amp; subcontractors to this project. The same contact or supplier
        can be linked to more than one project.
      </p>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <div className="mb-2 text-sm font-semibold">Contacts</div>
          {availableContacts.length > 0 ? (
            <form action={linkContactAction} className="mb-3 flex gap-2">
              <select name="contact_id" className="input flex-1" required defaultValue="">
                <option value="" disabled>
                  Choose a contact…
                </option>
                {availableContacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.company ? ` (${c.company})` : ""}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn-secondary whitespace-nowrap">
                + Link contact
              </button>
            </form>
          ) : (
            <p className="mb-3 text-xs text-gray-400">
              {linkedContacts.length > 0 ? "All contacts are already linked." : "No contacts yet — add one on the Contacts page."}
            </p>
          )}
          {linkedContacts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-300 p-4 text-center text-xs text-gray-500">
              No contacts linked yet.
            </div>
          ) : (
            <ul className="space-y-2">
              {linkedContacts.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium">{c.name}</div>
                    <div className="truncate text-xs text-gray-500">
                      {[c.company, c.email, c.phone].filter(Boolean).join(" · ") || "—"}
                    </div>
                  </div>
                  <form action={unlinkContactAction.bind(null, c.id)}>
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
          <div className="mb-2 text-sm font-semibold">Suppliers &amp; subcontractors</div>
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
              No suppliers or subcontractors linked yet.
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
