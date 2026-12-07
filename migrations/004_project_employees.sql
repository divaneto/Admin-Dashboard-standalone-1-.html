-- Links company employees to the projects they're staffed on, same pattern
-- as project_contacts/project_suppliers — shown in the new "Staff on site"
-- card alongside subcontractors.
CREATE TABLE IF NOT EXISTS project_employees (
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  PRIMARY KEY (project_id, employee_id)
);
