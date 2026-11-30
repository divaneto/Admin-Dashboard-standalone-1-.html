import { ensureSchema, query } from "@/lib/db";
import { ModalTrigger } from "@/components/Modal";
import { createContactAction } from "@/lib/actions";

export default async function ContactsPage() {
  await ensureSchema();
  const contacts = await query<{
    id: string;
    name: string;
    company: string | null;
    role: string | null;
    email: string | null;
    phone: string | null;
  }>("SELECT id, name, company, role, email, phone FROM contacts ORDER BY name");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Contacts</h1>
          <p className="text-sm text-gray-500">Search and update contacts.</p>
        </div>
        <div className="flex gap-2">
          <a href="/api/export/contacts" className="btn-secondary">⬇ Export CSV</a>
          <ModalTrigger buttonLabel="+ New record" title="New contact">
            <form action={createContactAction} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div><label className="label">Name</label><input name="name" required className="input" /></div>
                <div><label className="label">Company</label><input name="company" className="input" /></div>
                <div><label className="label">Role</label><input name="role" className="input" /></div>
                <div><label className="label">Email</label><input name="email" type="email" className="input" /></div>
                <div><label className="label">Phone</label><input name="phone" className="input" /></div>
                <div className="sm:col-span-2"><label className="label">Contact notes</label><textarea name="notes" rows={3} className="input" /></div>
              </div>
              <div className="flex justify-end gap-2 pt-2"><button type="submit" className="btn-primary">Save record</button></div>
            </form>
          </ModalTrigger>
        </div>
      </div>
      <div className="card">
        <input placeholder="Search contacts…" className="input mb-4 max-w-sm" disabled />
        {contacts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-gray-500">
            No records / Add a record or try another search.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
                <th className="py-2">Name</th><th className="py-2">Company</th><th className="py-2">Role</th><th className="py-2">Email</th><th className="py-2">Phone</th>
              </tr>
            </thead>
            <tbody>
              {contacts.map((c) => (
                <tr key={c.id} className="border-b border-gray-100 last:border-0">
                  <td className="py-2 font-medium">{c.name}</td>
                  <td className="py-2 text-gray-600">{c.company || "—"}</td>
                  <td className="py-2 text-gray-600">{c.role || "—"}</td>
                  <td className="py-2 text-gray-600">{c.email || "—"}</td>
                  <td className="py-2 text-gray-600">{c.phone || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
