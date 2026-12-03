import Link from "next/link";
import { ensureSchema, query } from "@/lib/db";
import {
  pipelineValueForProject,
  outstandingTotal,
  pendingVariationsTotal,
  approvedVariationsTotal,
  isStageOverdue,
  formatEUR,
  formatDateIE,
  type EnquiryLike,
  type QuotationLike,
  type StagePaymentLike,
  type VariationLike,
} from "@/lib/financials";
import { createProjectAction } from "@/lib/actions";
import { ModalTrigger } from "@/components/Modal";
import { ProjectFields } from "@/components/ProjectFields";
import { ImportButton } from "@/components/ImportButton";
import { stagePillClasses } from "@/lib/projectStages";

type ProjectRow = {
  id: string;
  project_name: string;
  client_name: string | null;
  site_address: string | null;
  stage: string;
  contract_value: string;
  next_action: string | null;
  follow_up_date: string | null;
};

const FILTERS = ["All projects", "Live jobs", "Sent quotes", "Unpaid stages", "Pending extras", "Delayed", "Follow-ups due"];

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string; view?: string }>;
}) {
  await ensureSchema();
  const { q = "", filter = "All projects", view = "table" } = await searchParams;

  const projects = await query<ProjectRow>(
    "SELECT id, project_name, client_name, site_address, stage, contract_value, next_action, follow_up_date FROM projects ORDER BY created_at DESC"
  );

  const today = new Date();
  const enriched = await Promise.all(
    projects.map(async (p) => {
      const [variations, stagePayments, enquiries, quotations] = await Promise.all([
        query<VariationLike>("SELECT approval_status, variation_value FROM variations WHERE project_id=$1", [p.id]),
        query<StagePaymentLike>(
          "SELECT status, stage_amount, amount_received, due_date FROM stage_payments WHERE project_id=$1",
          [p.id]
        ),
        query<EnquiryLike>("SELECT status, estimated_value FROM enquiries WHERE project_id=$1", [p.id]),
        query<QuotationLike & { status: string }>("SELECT status, quotation_value FROM quotations WHERE project_id=$1", [p.id]),
      ]);
      const outstanding = outstandingTotal(stagePayments);
      const pendingVar = pendingVariationsTotal(variations);
      const approvedVar = approvedVariationsTotal(variations);
      const pipeline = pipelineValueForProject(enquiries, quotations);
      const hasOverdueStage = stagePayments.some((s) => isStageOverdue(s, today));
      const hasSentQuote = quotations.some((q2) => q2.status === "Sent");
      const followUpDue = !!p.follow_up_date && new Date(p.follow_up_date) <= today;
      // ASSUMPTION: "delayed" = Live project with at least one overdue stage payment.
      const delayed = p.stage === "Live" && hasOverdueStage;
      return { p, outstanding, pendingVar, approvedVar, pipeline, delayed, hasSentQuote, followUpDue };
    })
  );

  const kpi = {
    pipeline: enriched.reduce((s, e) => s + e.pipeline, 0),
    active: projects.filter((p) => p.stage === "Live").length,
    delayed: enriched.filter((e) => e.delayed).length,
    outstanding: enriched.reduce((s, e) => s + e.outstanding, 0),
    unpaidStages: enriched.filter((e) => e.outstanding > 0).length,
    pendingVar: enriched.reduce((s, e) => s + e.pendingVar, 0),
    approvedVar: enriched.reduce((s, e) => s + e.approvedVar, 0),
    followUpsDue: enriched.filter((e) => e.followUpDue).length,
  };

  let rows = enriched;
  if (q.trim()) {
    const needle = q.trim().toLowerCase();
    rows = rows.filter(
      (r) =>
        r.p.project_name.toLowerCase().includes(needle) ||
        (r.p.client_name || "").toLowerCase().includes(needle) ||
        (r.p.site_address || "").toLowerCase().includes(needle)
    );
  }
  if (filter === "Live jobs") rows = rows.filter((r) => r.p.stage === "Live");
  else if (filter === "Sent quotes") rows = rows.filter((r) => r.hasSentQuote);
  else if (filter === "Unpaid stages") rows = rows.filter((r) => r.outstanding > 0);
  else if (filter === "Pending extras") rows = rows.filter((r) => r.pendingVar > 0);
  else if (filter === "Delayed") rows = rows.filter((r) => r.delayed);
  else if (filter === "Follow-ups due") rows = rows.filter((r) => r.followUpDue);

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-xl bg-navy-950 px-8 py-7 text-white">
        <div className="flex items-start justify-between gap-6">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-amber-500">H.I.M Construction Ltd</div>
            <h1 className="mt-1 text-3xl font-bold">Project workspace</h1>
            <p className="mt-1 text-white/70">Manage enquiries, live jobs and project finances in one place.</p>
          </div>
          <ModalTrigger buttonLabel="+ New project" title="New project">
            <form action={createProjectAction} className="space-y-4">
              <ProjectFields />
              <div className="flex justify-end gap-2 pt-2">
                <button type="submit" className="btn-primary">Save record</button>
              </div>
            </form>
          </ModalTrigger>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <Kpi icon="📄" label="Pipeline value" value={formatEUR(kpi.pipeline)} sub={`${projects.length === 0 ? 0 : enriched.filter(e=>e.pipeline>0).length} open opportunities`} />
        <Kpi icon="🏢" label="Active projects" value={String(kpi.active)} sub={`${kpi.delayed} delayed`} />
        <Kpi icon="€" label="Outstanding" value={formatEUR(kpi.outstanding)} sub={`${kpi.unpaidStages} unpaid stages`} />
        <Kpi icon="🔀" label="Variations" value={formatEUR(kpi.pendingVar)} sub={`${formatEUR(kpi.approvedVar)} approved`} />
        <Kpi icon="📅" label="Upcoming actions" value={String(kpi.followUpsDue)} sub="project follow-ups due" />
      </div>

      <div className="card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Projects</h2>
            <p className="text-sm text-gray-500">Project register</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href={`/api/export/projects`} className="btn-secondary">⬇ Export CSV</a>
            <ImportButton entity="project" label="Import CSV" />
            <div className="flex overflow-hidden rounded-lg border border-gray-300 text-sm">
              <a href={`?${qs({ q, filter, view: "table" })}`} className={`px-3 py-1.5 ${view !== "cards" ? "bg-navy-900 text-white" : "bg-white"}`}>☰ Table</a>
              <a href={`?${qs({ q, filter, view: "cards" })}`} className={`px-3 py-1.5 ${view === "cards" ? "bg-navy-900 text-white" : "bg-white"}`}>▦ Cards</a>
            </div>
          </div>
        </div>

        <form className="mb-3" action="/projects" method="get">
          <input type="hidden" name="filter" value={filter} />
          <input type="hidden" name="view" value={view} />
          <input name="q" defaultValue={q} placeholder="Search projects…" className="input max-w-sm" />
        </form>

        <div className="mb-4 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <a key={f} href={`?${qs({ q, filter: f, view })}`} className={`pill ${filter === f ? "pill-active" : "pill-inactive"}`}>
              {f}
            </a>
          ))}
        </div>

        {rows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-gray-500">
            No projects match this view.
          </div>
        ) : view === "cards" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map(({ p, outstanding, pendingVar }) => (
              <Link key={p.id} href={`/projects/${p.id}`} className="card block hover:border-amber-500">
                <div className="font-semibold">{p.project_name}</div>
                <div className="text-sm text-gray-500">{p.site_address || "—"}</div>
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-medium ${stagePillClasses(p.stage)}`}>{p.stage}</span>
                  <span className="text-gray-500">{formatEUR(Number(p.contract_value))}</span>
                </div>
                <div className="mt-2 text-xs text-gray-500">Outstanding {formatEUR(outstanding)} · Extras {formatEUR(pendingVar)}</div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="py-2 pr-4">Client / project</th>
                  <th className="py-2 pr-4">Site address</th>
                  <th className="py-2 pr-4">Project stage</th>
                  <th className="py-2 pr-4">Contract value</th>
                  <th className="py-2 pr-4">Extras pending</th>
                  <th className="py-2 pr-4">Outstanding</th>
                  <th className="py-2 pr-4">Next action</th>
                  <th className="py-2 pr-4">Follow-up</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ p, outstanding, pendingVar }) => (
                  <tr key={p.id} className="border-b border-gray-100 last:border-0">
                    <td className="py-2.5 pr-4">
                      <Link href={`/projects/${p.id}`} className="font-medium text-navy-900 hover:underline">
                        {p.client_name || p.project_name}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-4 text-gray-600">{p.site_address || "—"}</td>
                    <td className="py-2.5 pr-4">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${stagePillClasses(p.stage)}`}>{p.stage}</span>
                    </td>
                    <td className="py-2.5 pr-4">{formatEUR(Number(p.contract_value))}</td>
                    <td className="py-2.5 pr-4">{formatEUR(pendingVar)}</td>
                    <td className="py-2.5 pr-4">{formatEUR(outstanding)}</td>
                    <td className="py-2.5 pr-4 text-gray-600">{p.next_action || "—"}</td>
                    <td className="py-2.5 pr-4 text-gray-600">{formatDateIE(p.follow_up_date) || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 text-xs text-gray-400">{rows.length} project{rows.length === 1 ? "" : "s"}</div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="card">
          <h3 className="mb-2 font-semibold">Upcoming actions</h3>
          {enriched.filter((e) => e.p.next_action).length === 0 ? (
            <p className="text-sm text-gray-500">No dated follow-ups or tasks yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {enriched.filter((e) => e.p.next_action).map((e) => (
                <li key={e.p.id}>
                  <span className="font-medium">{e.p.project_name}</span> — {e.p.next_action}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card">
          <h3 className="mb-2 font-semibold">Payment milestones</h3>
          {kpi.unpaidStages === 0 ? (
            <p className="text-sm text-gray-500">No outstanding payment milestones with a due date.</p>
          ) : (
            <p className="text-sm text-gray-600">{kpi.unpaidStages} project(s) with unpaid stage balances.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function qs(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

function Kpi({ icon, label, value, sub }: { icon: string; label: string; value: string; sub: string }) {
  return (
    <div className="card">
      <div className="flex items-center gap-1.5 text-sm text-gray-500">
        <span>{icon}</span> {label}
      </div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
      <div className="text-xs text-gray-400">{sub}</div>
    </div>
  );
}

