type ProjectRow = { id: string; project_name: string };

export function EmployeeProjectsManager({
  linkedProjects,
  availableProjects,
  linkAction,
  unlinkAction,
}: {
  linkedProjects: ProjectRow[];
  availableProjects: ProjectRow[];
  linkAction: (formData: FormData) => void | Promise<void>;
  unlinkAction: (projectId: string) => void | Promise<void>;
}) {
  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">
        Projects this employee is staffed on. The same employee can be linked to more than one project.
      </p>

      {availableProjects.length > 0 ? (
        <form action={linkAction} className="flex gap-2">
          <select name="project_id" className="input flex-1" required defaultValue="">
            <option value="" disabled>
              Choose a project…
            </option>
            {availableProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_name}
              </option>
            ))}
          </select>
          <button type="submit" className="btn-secondary whitespace-nowrap">
            + Link project
          </button>
        </form>
      ) : (
        <p className="text-xs text-gray-400">
          {linkedProjects.length > 0 ? "All projects are already linked." : "No projects yet — add one on the Projects page."}
        </p>
      )}

      {linkedProjects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 p-4 text-center text-xs text-gray-500">
          No projects linked yet.
        </div>
      ) : (
        <ul className="space-y-2">
          {linkedProjects.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 px-3 py-2 text-sm"
            >
              <span className="min-w-0 truncate font-medium">{p.project_name}</span>
              <form action={unlinkAction.bind(null, p.id)}>
                <button type="submit" className="btn-secondary flex-none text-xs">
                  Unlink
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
