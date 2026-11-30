"use client";
import { useRef, useState } from "react";
import { confirmImportAction } from "@/lib/actions";

interface PreviewField {
  key: string;
  label: string;
}
interface PreviewRow {
  data: Record<string, string>;
  id: string | null;
  status: "new" | "duplicate" | "invalid";
  reason?: string;
}
interface PreviewResult {
  fields: PreviewField[];
  rows: PreviewRow[];
  counts: { total: number; new: number; duplicate: number; invalid: number };
}

const STATUS_STYLE: Record<PreviewRow["status"], string> = {
  new: "bg-emerald-50 text-emerald-700",
  duplicate: "bg-gray-100 text-gray-500",
  invalid: "bg-red-50 text-red-700",
};

export function ImportButton({ entity, label }: { entity: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handlePreview() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("Choose a CSV file first.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const csv = await file.text();
      const res = await fetch("/api/import/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity, csv }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Import preview failed");
      setPreview(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that file");
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setPreview(null);
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  const newRows = preview?.rows.filter((r) => r.status === "new") || [];

  return (
    <>
      <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>
        ⬆ {label}
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">{label}</h2>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  reset();
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕ Close
              </button>
            </div>

            {!preview ? (
              <div className="space-y-4">
                <p className="text-sm text-gray-500">
                  Choose a CSV file. Columns are matched by the same headers this app's own "Export CSV" uses, so a
                  file you exported from here will import cleanly. You'll see a preview — nothing is saved until you
                  confirm.
                </p>
                <input ref={fileRef} type="file" accept=".csv,text/csv" className="input" />
                {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" className="btn-primary" onClick={handlePreview} disabled={loading}>
                    {loading ? "Reading…" : "Preview import"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-3 text-sm">
                  <span className="rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-700">
                    {preview.counts.new} new
                  </span>
                  <span className="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-500">
                    {preview.counts.duplicate} duplicate (skipped)
                  </span>
                  <span className="rounded-full bg-red-50 px-3 py-1 font-medium text-red-700">
                    {preview.counts.invalid} invalid (skipped)
                  </span>
                </div>
                <div className="max-h-80 overflow-y-auto rounded-lg border border-gray-200">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-gray-50 text-left text-xs uppercase text-gray-500">
                      <tr>
                        <th className="px-3 py-2">Status</th>
                        {preview.fields.slice(0, 3).map((f) => (
                          <th key={f.key} className="px-3 py-2">{f.label}</th>
                        ))}
                        <th className="px-3 py-2">Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.rows.map((r, i) => (
                        <tr key={i} className="border-t border-gray-100">
                          <td className="px-3 py-2">
                            <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status]}`}>
                              {r.status}
                            </span>
                          </td>
                          {preview.fields.slice(0, 3).map((f) => (
                            <td key={f.key} className="px-3 py-2 text-gray-600">{r.data[f.key] || "—"}</td>
                          ))}
                          <td className="px-3 py-2 text-gray-400">{r.reason || ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <form action={confirmImportAction.bind(null, entity)} className="flex items-center justify-between gap-2 pt-2">
                  <input type="hidden" name="rows" value={JSON.stringify(newRows)} />
                  <button type="button" className="btn-secondary" onClick={reset}>
                    ← Choose a different file
                  </button>
                  <button type="submit" className="btn-primary" disabled={newRows.length === 0}>
                    Import {newRows.length} record{newRows.length === 1 ? "" : "s"}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
