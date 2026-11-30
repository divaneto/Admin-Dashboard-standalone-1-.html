import Link from "next/link";
import { ensureSchema, query } from "@/lib/db";
import { formatDateIE } from "@/lib/financials";
import { setRequestStatusAction, createManualRequestAction } from "@/lib/actions";
import { requireSessionEmail } from "@/lib/auth";
import { ModalTrigger } from "@/components/Modal";

export default async function RequestsPage() {
  await ensureSchema();
  const ownerEmail = await requireSessionEmail();

  const rows = await query<{
    id: string;
    project_id: string;
    project_name: string;
    share_label: string | null;
    requester_name: string;
    requester_email: string | null;
    message: string;
    status: string;
    created_at: string;
    has_photo: boolean;
  }>(
    `SELECT r.id, r.project_id, p.project_name, l.label AS share_label, r.requester_name, r.requester_email,
            r.message, r.status, r.created_at, (r.photo_data IS NOT NULL OR r.photo_url IS NOT NULL) AS has_photo
     FROM project_requests r
     JOIN projects p ON p.id = r.project_id
     LEFT JOIN project_share_links l ON l.id = r.share_link_id
     ORDER BY r.created_at DESC`
  );

  const projects = await query<{ id: string; project_name: string }>(
    "SELECT id, project_name FROM projects ORDER BY project_name"
  );

  // Who created each request and who last changed its status — from audit_events,
  // entity_type='request', keyed by entity_id (the request's own id).
  const history = rows.length
    ? await query<{ entity_id: string; action: string; actor: string | null; created_at: string }>(
        `SELECT entity_id, action, actor, created_at FROM audit_events
         WHERE entity_type = 'request' AND entity_id = ANY($1::uuid[])
         ORDER BY created_at ASC`,
        [rows.map((r) => r.id)]
      )
    : [];
  const createdBy = new Map<string, { actor: string | null; created_at: string }>();
  const lastStatusChange = new Map<string, { actor: string | null; created_at: string }>();
  for (const h of history) {
    if (h.action === "create") createdBy.set(h.entity_id, h);
    if (h.action === "status_change") lastStatusChange.set(h.entity_id, h); // ASC order, so last write wins
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Requests</h1>
          <p className="text-gray-500">Questions and change requests — from stakeholder links, or filed by you.</p>
        </div>
        <ModalTrigger buttonLabel="+ New request" title="File a request">
          <form action={createManualRequestAction} encType="multipart/form-data" className="space-y-3">
            <div className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600">
              Filed as <span className="font-medium text-gray-900">{ownerEmail}</span>
            </div>
            <div>
              <label className="label">Project</label>
              <select name="project_id" required className="input">
                <option value="">Select a project…</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Message</label>
              <textarea name="message" required rows={4} className="input" />
            </div>
            <div>
              <label className="label">Photo (optional)</label>
              <input name="photo" type="file" accept="image/*" className="input" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="submit" className="btn-primary">
                Save request
              </button>
            </div>
          </form>
        </ModalTrigger>
      </div>

      {rows.length === 0 ? (
        <div className="card text-center text-gray-500">No requests yet.</div>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const created = createdBy.get(r.id);
            const lastChange = lastStatusChange.get(r.id);
            return (
              <li key={r.id} className="card">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link href={`/projects/${r.project_id}`} className="font-semibold hover:underline">
                        {r.project_name}
                      </Link>
                      <span className="pill pill-inactive">{r.status}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-gray-500">
                      {r.requester_name}
                      {r.requester_email ? ` (${r.requester_email})` : ""}
                      {r.share_label ? ` · via "${r.share_label}"` : ""} · {formatDateIE(r.created_at)}
                    </div>
                    <p className="mt-2 text-sm text-gray-700">{r.message}</p>
                    {r.has_photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/request-photo/${r.id}`}
                        alt="Submitted photo"
                        className="mt-2 max-h-56 rounded-lg border border-gray-100 object-cover"
                      />
                    ) : null}
                    <div className="mt-2 space-y-0.5 text-[11px] text-gray-400">
                      {created ? <div>Created by {created.actor || "unknown"} · {formatDateIE(created.created_at)}</div> : null}
                      {lastChange ? (
                        <div>
                          Status last changed by {lastChange.actor || "unknown"} · {formatDateIE(lastChange.created_at)}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <form action={setRequestStatusAction.bind(null, r.id, r.project_id, r.status === "open" ? "resolved" : "open")}>
                    <button type="submit" className="btn-secondary whitespace-nowrap">
                      {r.status === "open" ? "Mark resolved" : "Reopen"}
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
