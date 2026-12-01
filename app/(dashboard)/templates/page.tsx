import { ensureSchema, query } from "@/lib/db";
import { ModalTrigger } from "@/components/Modal";
import { duplicateTemplateAction, updateTemplateAction, useTemplateAction } from "@/lib/actions";

export default async function TemplatesPage() {
  await ensureSchema();
  const templates = await query<{ id: string; title: string; category: string; body: string }>(
    "SELECT id, title, category, body FROM templates ORDER BY title"
  );
  const projects = await query<{ id: string; project_name: string }>(
    "SELECT id, project_name FROM projects ORDER BY project_name"
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Templates</h1>
          <p className="text-sm text-gray-500">
            Draft editable templates. Original contents were not recovered — these are clearly labeled drafts to customize.
            Safety documents require competent review before use.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/export/templates" className="btn-secondary">⬇ Export CSV</a>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {templates.map((t) => (
          <div key={t.id} className="card">
            <div className="text-xs font-semibold uppercase tracking-wide text-amber-600">{t.category}</div>
            <div className="mt-1 font-semibold">{t.title}</div>
            <p className="mt-2 line-clamp-3 text-sm text-gray-500">{t.body}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <ModalTrigger buttonLabel="Use template" buttonClassName="btn-primary text-xs px-3 py-1.5" title={`Use: ${t.title}`}>
                <form action={async (fd: FormData) => {
                  "use server";
                  await useTemplateAction(t.id, String(fd.get("project_id")));
                }} className="space-y-4">
                  <div>
                    <label className="label">Project</label>
                    <select name="project_id" required className="input">
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>{p.project_name}</option>
                      ))}
                    </select>
                  </div>
                  <p className="text-xs text-gray-500">Adds this template as a Document record on the chosen project.</p>
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="submit" className="btn-primary">Save record</button>
                  </div>
                </form>
              </ModalTrigger>
              <ModalTrigger buttonLabel="Customize copy" buttonClassName="btn-secondary text-xs px-3 py-1.5" title={`Customize: ${t.title}`}>
                <form action={updateTemplateAction.bind(null, t.id)} className="space-y-4">
                  <div><label className="label">Title</label><input name="title" defaultValue={t.title} className="input" /></div>
                  <div><label className="label">Category</label><input name="category" defaultValue={t.category} className="input" /></div>
                  <div><label className="label">Body</label><textarea name="body" defaultValue={t.body} rows={6} className="input" /></div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button formAction={duplicateTemplateAction.bind(null, t.id)} className="btn-secondary">Duplicate instead</button>
                    <button type="submit" className="btn-primary">Save record</button>
                  </div>
                </form>
              </ModalTrigger>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
