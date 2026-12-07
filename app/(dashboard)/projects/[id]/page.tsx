import Link from "next/link";
import { notFound } from "next/navigation";
import { ensureSchema, query, queryOne } from "@/lib/db";
import {
  revisedContractValue,
  outstandingTotal,
  pendingVariationsTotal,
  approvedVariationsTotal,
  formatEUR,
  formatDateIE,
  type VariationLike,
  type StagePaymentLike,
} from "@/lib/financials";
import { RECORD_TYPES, RECORD_TYPE_ORDER } from "@/lib/recordTypes";
import { ModalTrigger } from "@/components/Modal";
import { AddRecordFlow } from "@/components/AddRecordFlow";
import { EditRecordFlow } from "@/components/EditRecordFlow";
import { StatusSelect } from "@/components/StatusSelect";
import {
  duplicateProjectAction,
  updateProjectAction,
  deleteProjectAction,
  deleteRecordAction,
  createShareLinkAction,
  setShareLinkRevokedAction,
  linkContactToProjectAction,
  unlinkContactFromProjectAction,
  linkSupplierToProjectAction,
  unlinkSupplierFromProjectAction,
  linkEmployeeToProjectAction,
  unlinkEmployeeFromProjectAction,
} from "@/lib/actions";
import { ProjectFields } from "@/components/ProjectFields";
import { listShareLinks } from "@/lib/share";
import { ShareLinksCard } from "@/components/ShareLinksCard";
import { PeopleCard } from "@/components/PeopleCard";
import { StaffOnSiteCard } from "@/components/StaffOnSiteCard";
import { DeleteButton } from "@/components/DeleteButton";
import { RecordTitleWithTooltip } from "@/components/RecordTitleWithTooltip";

const STATUS_FIELD: Record<string, string> = {
  enquiry: "status",
  quotation: "status",
  variation: "approval_status",
  stage_payment: "status",
  task: "status",
};

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await ensureSchema();
  const { id } = await params;
  const { tab = "all" } = await searchParams;

  const project = await queryOne<{
    id: string;
    project_name: string;
    client_name: string | null;
    site_address: string | null;
    stage: string;
    contract_value: string;
    next_action: string | null;
    follow_up_date: string | null;
    scope_notes: string | null;
  }>("SELECT * FROM projects WHERE id=$1", [id]);
  if (!project) notFound();

  const recordsByType: Record<string, Record<string, unknown>[]> = {};
  for (const key of RECORD_TYPE_ORDER) {
    const def = RECORD_TYPES[key];
    recordsByType[key] = await query(`SELECT * FROM ${def.table} WHERE project_id=$1 ORDER BY created_at DESC`, [id]);
  }

  const variations = recordsByType.variation as unknown as VariationLike[];
  const stagePayments = recordsByType.stage_payment as unknown as StagePaymentLike[];
  const outstanding = outstandingTotal(stagePayments);
  const pendingVar = pendingVariationsTotal(variations);
  const approvedVar = approvedVariationsTotal(variations);
  const revised = revisedContractValue(Number(project.contract_value), variations);

  const allActivity = RECORD_TYPE_ORDER.flatMap((key) =>
    recordsByType[key].map((r) => ({ type: key, record: r }))
  ).sort((a, b) => new Date(b.record.created_at as string).getTime() - new Date(a.record.created_at as string).getTime());

  const tabs = ["all", ...RECORD_TYPE_ORDER];
  const shareLinks = await listShareLinks(project.id);

  const linkedContacts = await query<{ id: string; name: string; company: string | null; email: string | null; phone: string | null }>(
    `SELECT c.id, c.name, c.company, c.email, c.phone
     FROM contacts c JOIN project_contacts pc ON pc.contact_id = c.id
     WHERE pc.project_id = $1 ORDER BY c.name`,
    [id]
  );
  const availableContacts = await query<{ id: string; name: string; company: string | null; email: string | null; phone: string | null }>(
    `SELECT id, name, company, email, phone FROM contacts
     WHERE id NOT IN (SELECT contact_id FROM project_contacts WHERE project_id = $1)
     ORDER BY name`,
    [id]
  );
  const linkedSuppliers = await query<{ id: string; company_name: string; trade_category: string | null; email: string | null; phone: string | null }>(
    `SELECT s.id, s.company_name, s.trade_category, s.email, s.phone
     FROM suppliers_trades s JOIN project_suppliers ps ON ps.supplier_id = s.id
     WHERE ps.project_id = $1 ORDER BY s.company_name`,
    [id]
  );
  const availableSuppliers = await query<{ id: string; company_name: string; trade_category: string | null; email: string | null; phone: string | null }>(
    `SELECT id, company_name, trade_category, email, phone FROM suppliers_trades
     WHERE id NOT IN (SELECT supplier_id FROM project_suppliers WHERE project_id = $1)
     ORDER BY company_name`,
    [id]
  );
  const linkedEmployees = await query<{ id: string; full_name: string; role: string | null; phone: string | null }>(
    `SELECT e.id, e.full_name, e.role, e.phone
     FROM employees e JOIN project_employees pe ON pe.employee_id = e.id
     WHERE pe.project_id = $1 ORDER BY e.full_name`,
    [id]
  );
  const availableEmployees = await query<{ id: string; full_name: string; role: string | null; phone: string | null }>(
    `SELECT id, full_name, role, phone FROM employees
     WHERE active AND id NOT IN (SELECT employee_id FROM project_employees WHERE project_id = $1)
     ORDER BY full_name`,
    [id]
  );

  return (
    <div className="space-y-6">
      <div>
        <Link href="/projects" className="text-sm text-gray-500 hover:underline">
          ← All projects
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{project.project_name}</h1>
          <p className="text-gray-500">{project.site_address || "—"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/export/project/${project.id}`} className="btn-secondary">⬇ Export project</a>
          <form action={duplicateProjectAction.bind(null, project.id)}>
            <button type="submit" className="btn-secondary">⧉ Duplicate project</button>
          </form>
          <ModalTrigger buttonLabel="✎ Edit project" buttonClassName="btn-secondary" title="Edit project">
            <form action={updateProjectAction.bind(null, project.id)} className="space-y-4">
              <ProjectFields
                defaults={{
                  project_name: project.project_name,
                  client_name: project.client_name || "",
                  site_address: project.site_address || "",
                  stage: project.stage,
                  contract_value: project.contract_value,
                  next_action: project.next_action || "",
                  follow_up_date: project.follow_up_date ? String(project.follow_up_date).slice(0, 10) : "",
                  scope_notes: project.scope_notes || "",
                }}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="submit" className="btn-primary">Save record</button>
              </div>
            </form>
          </ModalTrigger>
          <DeleteButton
            action={deleteProjectAction.bind(null, project.id)}
            confirmText={`Delete project "${project.project_name}"? This also permanently deletes all of its records, share links and requests. This cannot be undone.`}
            label="✕ Delete project"
          />
        </div>
      </div>

      <div className="card">
        <h2 className="mb-3 font-semibold">Project summary</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <SummaryStat label="Stage" value={project.stage} />
          <SummaryStat label="Contract value" value={formatEUR(Number(project.contract_value))} sub={approvedVar ? `Revised ${formatEUR(revised)}` : undefined} />
          <SummaryStat label="Pending extras" value={formatEUR(pendingVar)} />
          <SummaryStat label="Outstanding" value={formatEUR(outstanding)} />
          <SummaryStat label="Next action" value={project.next_action || "—"} />
          <SummaryStat label="Follow-up" value={formatDateIE(project.follow_up_date) || "—"} />
        </div>
        {project.scope_notes ? (
          <div className="mt-4">
            <div className="label">Scope notes</div>
            <p className="text-sm text-gray-700">{project.scope_notes}</p>
          </div>
        ) : null}
      </div>

      <ShareLinksCard
        projectId={project.id}
        links={shareLinks.map((l) => ({ ...l, created_at: String(l.created_at) }))}
        createAction={createShareLinkAction.bind(null, project.id)}
        setRevokedAction={setShareLinkRevokedAction}
      />

      <PeopleCard
        projectId={project.id}
        linkedContacts={linkedContacts}
        availableContacts={availableContacts}
        linkContactAction={linkContactToProjectAction.bind(null, project.id)}
        unlinkContactAction={unlinkContactFromProjectAction.bind(null, project.id)}
      />

      <StaffOnSiteCard
        linkedEmployees={linkedEmployees}
        availableEmployees={availableEmployees}
        linkedSuppliers={linkedSuppliers}
        availableSuppliers={availableSuppliers}
        linkEmployeeAction={linkEmployeeToProjectAction.bind(null, project.id)}
        unlinkEmployeeAction={unlinkEmployeeFromProjectAction.bind(null, project.id)}
        linkSupplierAction={linkSupplierToProjectAction.bind(null, project.id)}
        unlinkSupplierAction={unlinkSupplierFromProjectAction.bind(null, project.id)}
      />

      <div className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Project history</h2>
          <ModalTrigger buttonLabel="+ Add record" title="Add record">
            <AddRecordFlow projectId={project.id} />
          </ModalTrigger>
        </div>

        <div className="mb-4 flex flex-wrap gap-2 border-b border-gray-200 pb-3">
          {tabs.map((t) => (
            <a
              key={t}
              href={`?tab=${t}`}
              className={`pill ${tab === t ? "pill-active" : "pill-inactive"}`}
            >
              {t === "all" ? "All activity" : RECORD_TYPES[t].label + "s"}
            </a>
          ))}
        </div>

        {tab === "all" ? (
          allActivity.length === 0 ? (
            <Empty />
          ) : (
            <ul className="space-y-2">
              {allActivity.map(({ type, record }, i) => (
                <RecordRow key={i} typeKey={type} record={record} projectId={project.id} />
              ))}
            </ul>
          )
        ) : recordsByType[tab].length === 0 ? (
          <Empty />
        ) : (
          <ul className="space-y-2">
            {recordsByType[tab].map((record, i) => (
              <RecordRow key={i} typeKey={tab} record={record} projectId={project.id} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function SummaryStat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <div className="text-xs text-gray-500">{label}</div>
      <div className="font-semibold">{value}</div>
      {sub ? <div className="text-xs text-amber-600">{sub}</div> : null}
    </div>
  );
}

function Empty() {
  return (
    <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-gray-500">
      No records yet. Use "+ Add record" above.
    </div>
  );
}

function RecordRow({
  typeKey,
  record,
  projectId,
}: {
  typeKey: string;
  record: Record<string, unknown>;
  projectId: string;
}) {
  const def = RECORD_TYPES[typeKey];
  const title = String(record[def.titleField] ?? def.label);
  const statusField = STATUS_FIELD[typeKey];
  const statusDef = statusField ? def.fields.find((f) => f.name === statusField) : undefined;
  const hasAttachment = !!record.attachment_name;
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 px-3 py-2.5 hover:bg-gray-50">
      <div className="min-w-0">
        <RecordTitleWithTooltip title={title} content={record[def.contentField]} />
        <div className="truncate text-xs text-gray-500">
          {def.label} · {formatDateIE(record.created_at as string)}
        </div>
      </div>
      <div className="flex flex-none items-center gap-2">
        {hasAttachment ? (
          <a href={`/api/attachment/${def.table}/${record.id}`} target="_blank" className="text-xs text-navy-900 underline">
            📎 {String(record.attachment_name)}
          </a>
        ) : null}
        {statusDef && statusDef.options ? (
          <StatusSelect
            typeKey={typeKey}
            recordId={String(record.id)}
            projectId={projectId}
            statusField={statusField}
            options={statusDef.options}
            value={String(record[statusField])}
          />
        ) : null}
        <ModalTrigger buttonLabel="✎ Edit" buttonClassName="btn-secondary" title={`Edit ${def.label.toLowerCase()}`}>
          <EditRecordFlow typeKey={typeKey} projectId={projectId} record={record} />
        </ModalTrigger>
        <DeleteButton
          action={deleteRecordAction.bind(null, typeKey, String(record.id), projectId)}
          confirmText={`Delete this ${def.label.toLowerCase()} — "${title}"? This cannot be undone.`}
        />
      </div>
    </li>
  );
}
