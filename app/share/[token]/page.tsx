import Image from "next/image";
import { ensureSchema, query, queryOne } from "@/lib/db";
import { resolveShareToken } from "@/lib/share";
import { submitShareRequestAction } from "@/lib/actions";
import { formatDateIE } from "@/lib/financials";

// Public stakeholder view. Deliberately selects ONLY non-financial columns
// at every query below — contract value, quotation/variation amounts,
// stage-payment amounts and any attachment other than a site photo are
// never fetched here, so there is nothing financial for this page to leak.
export default async function SharePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ sent?: string }>;
}) {
  await ensureSchema();
  const { token } = await params;
  const { sent } = await searchParams;
  const resolved = await resolveShareToken(token);

  if (!resolved) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f3f0] px-4">
        <div className="w-full max-w-sm rounded-xl bg-white p-8 text-center shadow-lg">
          <h1 className="mb-2 text-lg font-bold text-navy-950">Link not available</h1>
          <p className="text-sm text-gray-500">
            This link has been revoked or doesn&apos;t exist. Please contact H.I.M Construction Ltd for an
            up-to-date link.
          </p>
        </div>
      </div>
    );
  }

  const { project } = resolved;

  const sitePhotos = await query<{
    id: string;
    title: string;
    taken_on: string | null;
    location_caption: string | null;
    has_attachment: boolean;
  }>(
    `SELECT id, title, taken_on, location_caption, (attachment_data IS NOT NULL OR attachment_url IS NOT NULL) AS has_attachment
     FROM site_photos WHERE project_id = $1 ORDER BY created_at DESC`,
    [project.id]
  );

  const quotations = await query<{ title: string; status: string; created_at: string }>(
    "SELECT title, status, created_at FROM quotations WHERE project_id = $1 ORDER BY created_at DESC",
    [project.id]
  );
  const variations = await query<{ title: string; approval_status: string; created_at: string }>(
    "SELECT title, approval_status, created_at FROM variations WHERE project_id = $1 ORDER BY created_at DESC",
    [project.id]
  );
  const stagePayments = await query<{ payment_stage: string; status: string; due_date: string | null }>(
    "SELECT payment_stage, status, due_date FROM stage_payments WHERE project_id = $1 ORDER BY created_at DESC",
    [project.id]
  );
  const tasks = await query<{ title: string; status: string; due_date: string | null }>(
    "SELECT title, status, due_date FROM tasks WHERE project_id = $1 ORDER BY created_at DESC",
    [project.id]
  );

  // Just a headcount, never names or hours — safe for anyone holding this
  // link to see.
  const onSiteRow = await queryOne<{ count: string }>(
    "SELECT COUNT(DISTINCT employee_id)::text AS count FROM timesheet_entries WHERE project_id = $1 AND work_date = CURRENT_DATE",
    [project.id]
  );
  const onSiteToday = Number(onSiteRow?.count || 0);

  return (
    <div className="min-h-screen bg-[#f4f3f0]">
      <div className="bg-navy-950 px-4 py-8 text-white">
        <div className="mx-auto max-w-2xl">
          <div className="mb-1 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-white">
              <Image src="/him-icon.svg" alt="H.I.M Construction" width={32} height={32} className="h-full w-full object-contain" />
            </div>
            <span className="text-sm text-white/60">H.I.M Construction Ltd</span>
          </div>
          <h1 className="text-2xl font-bold">{project.project_name}</h1>
          <p className="mt-1 text-white/70">{project.site_address || "—"}</p>
          <span className="mt-2 inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
            {project.stage}
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-2xl space-y-6 px-4 py-6">
        <div className="card flex items-center gap-3">
          <span className="text-2xl">👷</span>
          <div>
            <div className="text-xs uppercase tracking-wide text-gray-500">On site today</div>
            <div className="text-lg font-semibold">
              {onSiteToday} {onSiteToday === 1 ? "employee" : "employees"}
            </div>
          </div>
        </div>

        {project.scope_notes ? (
          <div className="card">
            <h2 className="mb-2 font-semibold">Scope</h2>
            <p className="text-sm text-gray-700">{project.scope_notes}</p>
          </div>
        ) : null}

        {project.next_action || project.follow_up_date ? (
          <div className="card">
            <h2 className="mb-2 font-semibold">Next action</h2>
            <p className="text-sm text-gray-700">{project.next_action || "—"}</p>
            {project.follow_up_date ? (
              <p className="mt-1 text-xs text-gray-500">Follow-up: {formatDateIE(project.follow_up_date)}</p>
            ) : null}
          </div>
        ) : null}

        <div className="card">
          <h2 className="mb-3 font-semibold">Site photos</h2>
          {sitePhotos.length === 0 ? (
            <p className="text-sm text-gray-500">No site photos yet.</p>
          ) : (
            <ul className="space-y-3">
              {sitePhotos.map((p) => (
                <li key={p.id} className="border-b border-gray-100 pb-3 last:border-0 last:pb-0">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{p.title}</span>
                    <span className="text-xs text-gray-500">{formatDateIE(p.taken_on) || "—"}</span>
                  </div>
                  {p.location_caption ? <p className="text-xs text-gray-500">{p.location_caption}</p> : null}
                  {p.has_attachment ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/share-attachment/${token}/${p.id}`}
                      alt={p.title}
                      className="mt-2 max-h-72 rounded-lg border border-gray-100 object-cover"
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        {quotations.length || variations.length || stagePayments.length || tasks.length ? (
          <div className="card">
            <h2 className="mb-3 font-semibold">Progress</h2>
            <ul className="space-y-2 text-sm">
              {quotations.map((q, i) => (
                <ProgressRow key={`q${i}`} label={`Quotation: ${q.title}`} status={q.status} />
              ))}
              {variations.map((v, i) => (
                <ProgressRow key={`v${i}`} label={`Variation: ${v.title}`} status={v.approval_status} />
              ))}
              {stagePayments.map((s, i) => (
                <ProgressRow key={`s${i}`} label={`Payment stage: ${s.payment_stage}`} status={s.status} />
              ))}
              {tasks.map((t, i) => (
                <ProgressRow key={`t${i}`} label={t.title} status={t.status} />
              ))}
            </ul>
          </div>
        ) : null}

        <div className="card">
          <h2 className="mb-1 font-semibold">Send a request or question</h2>
          <p className="mb-3 text-xs text-gray-500">
            Let us know about anything you&apos;ve spotted, a change you&apos;d like, or a question — with a
            photo if it helps.
          </p>
          {sent ? (
            <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              Thanks — your message has been sent.
            </div>
          ) : (
            <form action={submitShareRequestAction.bind(null, token)} encType="multipart/form-data" className="space-y-3">
              <div className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600">
                Submitting as <span className="font-medium text-gray-900">{resolved.recipientName}</span>
                {resolved.recipientEmail ? ` (${resolved.recipientEmail})` : ""}
              </div>
              <div>
                <label className="label">Message</label>
                <textarea name="message" required rows={4} className="input" />
              </div>
              <div>
                <label className="label">Photo (optional)</label>
                <input name="photo" type="file" accept="image/*" className="input" />
              </div>
              <button type="submit" className="btn-primary w-full justify-center">
                Send
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function ProgressRow({ label, status }: { label: string; status: string }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 px-3 py-2">
      <span className="truncate">{label}</span>
      <span className="pill pill-inactive flex-none">{status}</span>
    </li>
  );
}
