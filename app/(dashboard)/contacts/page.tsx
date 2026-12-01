import { ensureSchema, query } from "@/lib/db";
import { ModalTrigger } from "@/components/Modal";
import { createContactAction, updateContactAction, deleteContactAction } from "@/lib/actions";
import { DeleteButton } from "@/components/DeleteButton";
import { ImportButton } from "@/components/ImportButton";

function ContactFields({ defaults }: { defaults?: Record<string, string> }) {
  const d = defaults || {};
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div><label className="label">Name</label><input name="name" required defaultValue={d.name} className="input" /></div>
      <div><label className="label">Company</label><input name="company" defaultValue={d.company} className="input" /></div>
      <div><label className="label">Role</label><input name="role" defaultValue={d.role} className="input" /></div>
      <div><label className="label">Email</label><input name="email" type="email" defaultValue={d.email} className="input" /></div>
      <div><label className="label">Phone</label><input name="phone" defaultValue={d.phone} className="input" /></div>
      <div className="sm:col-span-2"><label className="label">Contact notes</label><textarea name="notes" rows={3} defaultValue={d.notes} className="input" /></div>
    </div>
  );
}

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await ensureSchema();
  const { q = "" } = await searchParams;
  const allContacts = await query<{
    id: string;
    name: string;
    company: string | null;
    role: string | null;
    email: string | null;
    phone: string | null;
    notes: string | null;
  }>("SELECT id, name, company, role, email, phone, notes FROM contacts ORDER BY name");

  const needle = q.trim().toLowerCase();
  const contacts = needle
    ? allContacts.filter(
        (c) =>
          c.name.toLowerCase().includes(needle) ||
          (c.company || "").toLowerCase().includes(needle) ||
          (c.email || "").toLowerCase().includes(needle)
      )
    : allContacts;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Contacts</h1>
          <p className="text-sm text-gray-500">Search and update contacts.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/export/contacts" className="btn-secondary">⬇ Export CSV</a>
          <ImportButton entity="contact" label="Import CSV" />
          <ModalTrigger buttonLabel="+ New record" title="New contact">
            <form action={createContactAction} className="space-y-4">
              <ContactFields />
              <div className="flex justify-end gap-2 pt-2"><button type="submit" className="btn-primary">Save record</button></div>
            </form>
          </ModalTrigger>
        </div>
      </div>
      <div className="card">
        <form className="mb-4" action="/contacts" method="get">
          <input name="q" defaultValue={q} placeholder="Search contacts…" className="input max-w-sm" />
        </form>
        {contacts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-gray-500">
            No records / Add a record or try another search.
          </div>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
                <th className="py-2">Name</th><th className="py-2">Company</th><th className="py-2">Role</th><th className="py-2">Email</th><th className="py-2">Phone</th><th className="py-2"></th>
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
                  <td className="py-2 text-right">
                    <div className="flex justify-end gap-2">
                      <ModalTrigger buttonLabel="✎ Edit" buttonClassName="btn-secondary" title="Edit contact">
                        <form action={updateContactAction.bind(null, c.id)} className="space-y-4">
                          <ContactFields
                            defaults={{
                              name: c.name,
                              company: c.company || "",
                              role: c.role || "",
                              email: c.email || "",
                              phone: c.phone || "",
                              notes: c.notes || "",
                            }}
                          />
                          <div className="flex justify-end gap-2 pt-2"><button type="submit" className="btn-primary">Save record</button></div>
                        </form>
                      </ModalTrigger>
                      <DeleteButton
                        action={deleteContactAction.bind(null, c.id)}
                        confirmText={`Delete contact "${c.name}"? This cannot be undone.`}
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
