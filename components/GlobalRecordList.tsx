import Link from "next/link";
import { query } from "@/lib/db";
import { RECORD_TYPES } from "@/lib/recordTypes";
import { formatDateIE } from "@/lib/financials";
import { ModalTrigger } from "@/components/Modal";
import { AddRecordFlow } from "@/components/AddRecordFlow";
import { EditRecordFlow } from "@/components/EditRecordFlow";
import { DeleteButton } from "@/components/DeleteButton";
import { RecordTitleWithTooltip } from "@/components/RecordTitleWithTooltip";
import { deleteRecordAction } from "@/lib/actions";

export async function GlobalRecordList({ typeKey, q = "" }: { typeKey: string; q?: string }) {
  const def = RECORD_TYPES[typeKey];
  const allRows = await query<Record<string, unknown>>(
    `SELECT r.*, p.project_name FROM ${def.table} r JOIN projects p ON p.id = r.project_id ORDER BY r.created_at DESC`
  );
  const projects = await query<{ id: string; project_name: string }>(
    "SELECT id, project_name FROM projects ORDER BY project_name"
  );

  const needle = q.trim().toLowerCase();
  const rows = needle
    ? allRows.filter(
        (r) =>
          String(r[def.titleField] ?? "").toLowerCase().includes(needle) ||
          String(r.project_name ?? "").toLowerCase().includes(needle)
      )
    : allRows;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">{def.label}s</h1>
          <p className="text-sm text-gray-500">Search and update {def.label.toLowerCase()}s.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/export/records/${typeKey}`} className="btn-secondary">⬇ Export CSV</a>
          <ModalTrigger buttonLabel={`+ New ${def.label.toLowerCase()}`} title={`New ${def.label.toLowerCase()}`}>
            <AddRecordFlow projects={projects} onlyType={typeKey} />
          </ModalTrigger>
        </div>
      </div>

      <div className="card">
        <form className="mb-4" method="get">
          <input name="q" defaultValue={q} placeholder={`Search ${def.label.toLowerCase()}s…`} className="input max-w-sm" />
        </form>
        {rows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-gray-500">
            No records / Add a record or try another search.
          </div>
        ) : (
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={String(r.id)} className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2.5 hover:bg-gray-50">
                <div>
                  <RecordTitleWithTooltip
                    title={String(r[def.titleField] ?? def.label)}
                    content={r[def.contentField]}
                  />
                  <div className="text-xs text-gray-500">
                    <Link href={`/projects/${r.project_id}`} className="hover:underline">
                      {String(r.project_name)}
                    </Link>{" "}
                    · {formatDateIE(r.created_at as string)}
                  </div>
                </div>
                <div className="flex flex-none items-center gap-2">
                  {r.attachment_name ? (
                    <a href={`/api/attachment/${def.table}/${r.id}`} target="_blank" className="text-xs text-navy-900 underline">
                      📎 File
                    </a>
                  ) : null}
                  <ModalTrigger buttonLabel="✎ Edit" buttonClassName="btn-secondary" title={`Edit ${def.label.toLowerCase()}`}>
                    <EditRecordFlow typeKey={typeKey} projectId={String(r.project_id)} record={r} />
                  </ModalTrigger>
                  <DeleteButton
                    action={deleteRecordAction.bind(null, typeKey, String(r.id), String(r.project_id))}
                    confirmText={`Delete this ${def.label.toLowerCase()} — "${String(r[def.titleField] ?? def.label)}"? This cannot be undone.`}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
