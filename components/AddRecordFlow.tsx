"use client";
import { useState } from "react";
import { RECORD_TYPES, RECORD_TYPE_ORDER } from "@/lib/recordTypes";
import { createRecordAction } from "@/lib/actions";

export function AddRecordFlow({
  projectId,
  projects,
  onlyType,
}: {
  projectId?: string;
  projects?: { id: string; project_name: string }[];
  onlyType?: string;
}) {
  const [typeKey, setTypeKey] = useState<string | null>(onlyType || null);
  const [chosenProjectId, setChosenProjectId] = useState(projectId || "");

  if (!projectId && projects && !chosenProjectId) {
    return (
      <div className="space-y-3">
        <label className="label">Project</label>
        <select className="input" onChange={(e) => setChosenProjectId(e.target.value)} defaultValue="">
          <option value="" disabled>
            Choose a project…
          </option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.project_name}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (!typeKey) {
    return (
      <div className="grid grid-cols-2 gap-3">
        {RECORD_TYPE_ORDER.map((key) => {
          const def = RECORD_TYPES[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTypeKey(key)}
              className="rounded-lg border border-gray-200 p-4 text-left hover:border-amber-500 hover:bg-amber-50"
            >
              <div className="font-medium">{def.label}</div>
              <div className="text-xs text-gray-500">Add a {def.label.toLowerCase()} record</div>
            </button>
          );
        })}
      </div>
    );
  }

  const def = RECORD_TYPES[typeKey];
  const bound = createRecordAction.bind(null, typeKey);

  return (
    <form action={bound} encType="multipart/form-data" className="space-y-4">
      <input type="hidden" name="project_id" value={chosenProjectId} />
      {!onlyType ? (
        <button type="button" onClick={() => setTypeKey(null)} className="text-sm text-gray-500 hover:underline">
          ← Choose a different record type
        </button>
      ) : null}
      {projects ? (
        <div>
          <label className="label">Project</label>
          <select
            className="input"
            value={chosenProjectId}
            onChange={(e) => setChosenProjectId(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_name}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {def.fields.map((f) => (
          <div key={f.name} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
            <label className="label">{f.label}</label>
            {f.type === "select" ? (
              <select name={f.name} defaultValue={f.default} className="input">
                {(f.options || []).map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <textarea name={f.name} rows={3} className="input" />
            ) : (
              <input
                name={f.name}
                type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
                step={f.type === "number" ? "0.01" : undefined}
                defaultValue={f.default}
                required={f.required}
                className="input"
              />
            )}
          </div>
        ))}
        {def.hasAttachment ? (
          <div className="sm:col-span-2">
            <label className="label">Attachment</label>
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
