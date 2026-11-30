import { RECORD_TYPES } from "@/lib/recordTypes";
import { updateRecordAction } from "@/lib/actions";

function toDateInputValue(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).slice(0, 10);
}

export function EditRecordFlow({
  typeKey,
  projectId,
  record,
}: {
  typeKey: string;
  projectId: string;
  record: Record<string, unknown>;
}) {
  const def = RECORD_TYPES[typeKey];
  const bound = updateRecordAction.bind(null, typeKey, String(record.id), projectId);

  return (
    <form action={bound} encType="multipart/form-data" className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {def.fields.map((f) => {
          const current = record[f.name];
          return (
            <div key={f.name} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
              <label className="label">{f.label}</label>
              {f.type === "select" ? (
                <select name={f.name} defaultValue={current != null ? String(current) : f.default} className="input">
                  {(f.options || []).map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea name={f.name} rows={3} defaultValue={current != null ? String(current) : ""} className="input" />
              ) : (
                <input
                  name={f.name}
                  type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
                  step={f.type === "number" ? "0.01" : undefined}
                  defaultValue={f.type === "date" ? toDateInputValue(current) : current != null ? String(current) : ""}
                  required={f.required}
                  className="input"
                />
              )}
            </div>
          );
        })}
        {def.hasAttachment ? (
          <div className="sm:col-span-2">
            <label className="label">Attachment</label>
            {record.attachment_name ? (
              <div className="mb-1 text-xs text-gray-500">
                Current file: <span className="font-medium">{String(record.attachment_name)}</span> — choose a new file below to replace it, or leave blank to keep it.
              </div>
            ) : null}
            <input name="attachment" type="file" className="input" />
            <div className="mt-1 text-xs text-gray-400">Up to 25 MB</div>
          </div>
        ) : null}
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button type="submit" className="btn-primary">
          Save record
        </button>
      </div>
    </form>
  );
}
