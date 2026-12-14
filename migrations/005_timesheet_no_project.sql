-- Employees sometimes work a job on day one, before it's been entered into
-- the CRM as a project (or that may never happen for a small one-off job).
-- The weekly timesheet grid already let a day's project select be left on
-- "—", but hours typed in without a project were silently dropped by
-- saveTimesheetWeekAction. To actually store those hours, project_id has to
-- become optional, and the uniqueness that included it has to drop to just
-- (employee_id, work_date) — the app already keeps at most one row per
-- employee per day (saveTimesheetWeekAction deletes any other project's row
-- for that day before writing), so this makes the schema match that
-- invariant instead of (accidentally) keying on project too.
ALTER TABLE timesheet_entries ALTER COLUMN project_id DROP NOT NULL;
ALTER TABLE timesheet_entries DROP CONSTRAINT IF EXISTS timesheet_entries_employee_id_project_id_work_date_key;
ALTER TABLE timesheet_entries ADD CONSTRAINT timesheet_entries_employee_id_work_date_key UNIQUE (employee_id, work_date);
