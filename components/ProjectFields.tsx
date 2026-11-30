export function ProjectFields({ defaults }: { defaults?: Record<string, string> }) {
  const d = defaults || {};
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label className="label">Project name</label>
        <input name="project_name" defaultValue={d.project_name} required className="input" />
      </div>
      <div>
        <label className="label">Client name</label>
        <input name="client_name" defaultValue={d.client_name} className="input" />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Site address</label>
        <input name="site_address" defaultValue={d.site_address} className="input" />
      </div>
      <div>
        <label className="label">Project stage</label>
        <select name="stage" defaultValue={d.stage || "Live"} className="input">
          <option>Live</option>
          <option>Enquiry</option>
          <option>Quoted</option>
          <option>Complete</option>
          <option>On hold</option>
        </select>
      </div>
      <div>
        <label className="label">Contract value (€)</label>
        <input name="contract_value" type="number" step="0.01" defaultValue={d.contract_value} className="input" />
      </div>
      <div>
        <label className="label">Next action</label>
        <input name="next_action" defaultValue={d.next_action} className="input" />
      </div>
      <div>
        <label className="label">Follow-up date</label>
        <input name="follow_up_date" type="date" defaultValue={d.follow_up_date} className="input" />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Scope and notes</label>
        <textarea name="scope_notes" defaultValue={d.scope_notes} rows={3} className="input" />
      </div>
    </div>
  );
}
