import Link from "next/link";
import { ensureSchema, query } from "@/lib/db";
import { formatDateIE } from "@/lib/financials";
import { setRequestStatusAction } from "@/lib/actions";

export default async function RequestsPage() {
  await ensureSchema();
  const rows = await query<{
    id: string;
    project_id: string;
    project_name: string;
    share_label: string | null;
    requester_name: string;
    message: string;
    status: string;
    created_at: string;
    has_photo: boolean;
  }>(
    `SELECT r.id, r.project_id, p.project_name, l.label AS share_label, r.requester_name, r.message,
            r.status, r.created_at, (r.photo_data IS NOT NULL) AS has_photo
     FROM project_requests r
     JOIN projects p ON p.id = r.project_id
     LEFT JOIN project_share_links l ON l.id = r.share_link_id
     ORDER BY r.created_at DESC`
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Requests</h1>
        <p className="text-gray-500">Questions and change requests submitted through project share links.</p>
      </div>

      {rows.length === 0 ? (
        <div className="card text-center text-gray-500">No requests yet.</div>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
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
                </div>
                <form action={setRequestStatusAction.bind(null, r.id, r.project_id, r.status === "open" ? "resolved" : "open")}>
                  <button type="submit" className="btn-secondary whitespace-nowrap">
                    {r.status === "open" ? "Mark resolved" : "Reopen"}
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
