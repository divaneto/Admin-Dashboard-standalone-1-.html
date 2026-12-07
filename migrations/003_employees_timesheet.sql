-- Employee roster + weekly timesheet (WRC) for payslip hours, and a daily
-- on-site headcount per project derived from it (shown on the public share
-- page — a plain count, never names or hours, so it stays safe to show
-- anyone holding that project's share link).

CREATE TABLE IF NOT EXISTS employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  role TEXT,
  phone TEXT,
  email TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS timesheet_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  work_date DATE NOT NULL,
  hours_worked NUMERIC(5,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (employee_id, project_id, work_date)
);

CREATE INDEX IF NOT EXISTS idx_timesheet_entries_project_date ON timesheet_entries(project_id, work_date);
CREATE INDEX IF NOT EXISTS idx_timesheet_entries_employee ON timesheet_entries(employee_id);
