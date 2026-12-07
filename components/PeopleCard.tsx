type ContactRow = { id: string; name: string; company: string | null; email: string | null; phone: string | null };

export function PeopleCard({
  linkedContacts,
  availableContacts,
  linkContactAction,
  unlinkContactAction,
}: {
  projectId: string;
  linkedContacts: ContactRow[];
  availableContacts: ContactRow[];
  linkContactAction: (formData: FormData) => void | Promise<void>;
  unlinkContactAction: (contactId: string) => void | Promise<void>;
}) {
  return (
    <div className="card">
      <h2 className="mb-3 font-semibold">Contacts</h2>
      <p className="mb-4 text-xs text-gray-500">
        Link existing contacts (clients, architects, etc.) to this project. The same contact can be linked to more
        than one project.
      </p>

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
  );
}
