CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  company TEXT,
  role TEXT,
  email TEXT,
  phone TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS suppliers_trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name TEXT NOT NULL,
  trade_category TEXT,
  contact_person TEXT,
  email TEXT,
  phone TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_name TEXT NOT NULL,
  client_contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
  client_name TEXT,
  site_address TEXT,
  stage TEXT NOT NULL DEFAULT 'Live',
  contract_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  next_action TEXT,
  follow_up_date DATE,
  scope_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS project_contacts (
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  contact_id UUID REFERENCES contacts(id) ON DELETE CASCADE,
  PRIMARY KEY (project_id, contact_id)
);

CREATE TABLE IF NOT EXISTS project_suppliers (
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES suppliers_trades(id) ON DELETE CASCADE,
  PRIMARY KEY (project_id, supplier_id)
);

CREATE TABLE IF NOT EXISTS enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'New',
  received_date DATE,
  source TEXT,
  estimated_value NUMERIC(12,2),
  scope_requirements TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft',
  quotation_value NUMERIC(12,2),
  sent_date DATE,
  valid_until DATE,
  scope_exclusions_terms TEXT,
  attachment_name TEXT,
  attachment_mime TEXT,
  attachment_data BYTEA,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS variations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'Pending',
  variation_value NUMERIC(12,2),
  submitted_date DATE,
  approval_reference TEXT,
  scope_measurements_decision TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stage_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  payment_stage TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Planned',
  stage_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount_received NUMERIC(12,2) NOT NULL DEFAULT 0,
  due_date DATE,
  last_payment_received_date DATE,
  invoice_reference TEXT,
  terms_notes TEXT,
  attachment_name TEXT,
  attachment_mime TEXT,
  attachment_data BYTEA,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open',
  due_date DATE,
  assigned_to TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  doc_type TEXT NOT NULL DEFAULT 'Drawing',
  doc_date DATE,
  revision_reference TEXT,
  notes_content TEXT,
  attachment_name TEXT,
  attachment_mime TEXT,
  attachment_data BYTEA,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS site_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  taken_on DATE,
  location_caption TEXT,
  attachment_name TEXT,
  attachment_mime TEXT,
  attachment_data BYTEA,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS communications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'Email',
  comm_date DATE,
  participants TEXT,
  message_minutes_decision TEXT,
  attachment_name TEXT,
  attachment_mime TEXT,
  attachment_data BYTEA,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS company_branding (
  id INT PRIMARY KEY DEFAULT 1,
  company_name TEXT NOT NULL DEFAULT 'H.I.M Construction Ltd',
  logo_mime TEXT,
  logo_data BYTEA,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (id = 1)
);

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID,
  action TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO company_branding (id, company_name) VALUES (1, 'H.I.M Construction Ltd')
  ON CONFLICT (id) DO NOTHING;

INSERT INTO templates (title, category, body)
  SELECT * FROM (VALUES
    ('QS quotation', 'Quotation', 'Draft quotation template — original wording not recovered. Replace with your standard scope, pricing and terms.'),
    ('Measured bill of quantities', 'BOQ', 'Draft BOQ template — original wording not recovered. List items, quantities and unit rates.'),
    ('Staged payment plan', 'Payment plan', 'Draft payment-plan template — original wording not recovered. Outline payment stages, amounts and due dates.'),
    ('Site-specific method statement', 'Method statement', 'Draft method statement template — original wording not recovered. Describe sequence of works, hazards and controls.'),
    ('Construction stage safety plan', 'Safety document', 'Draft safety plan template — original wording not recovered. Requires competent review before use on site.'),
    ('Client update and approval request', 'Client email', 'Draft client email template — original wording not recovered. Summarise progress and request approval/decision.')
  ) AS v(title, category, body)
  WHERE NOT EXISTS (SELECT 1 FROM templates);

CREATE TABLE IF NOT EXISTS project_share_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  token TEXT UNIQUE NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  revoked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_share_links_token ON project_share_links(token);
CREATE INDEX IF NOT EXISTS idx_project_share_links_project ON project_share_links(project_id);

CREATE TABLE IF NOT EXISTS project_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  share_link_id UUID REFERENCES project_share_links(id) ON DELETE SET NULL,
  requester_name TEXT NOT NULL,
  message TEXT NOT NULL,
  photo_name TEXT,
  photo_mime TEXT,
  photo_data BYTEA,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_requests_project ON project_requests(project_id);

-- Seed the one real project recovered from the transcribed import (Adrian).
INSERT INTO projects (project_name, stage, contract_value, scope_notes)
  SELECT 'Adrian', 'Live', 2800.00, 'Skim and floor, Carpentry cover up walls'
  WHERE NOT EXISTS (SELECT 1 FROM projects WHERE project_name = 'Adrian');

INSERT INTO site_photos (project_id, title, taken_on, location_caption)
  SELECT p.id, 'Skim ceiling', NULL, 'Attachment not recovered (metadata only)'
  FROM projects p
  WHERE p.project_name = 'Adrian'
    AND NOT EXISTS (SELECT 1 FROM site_photos sp WHERE sp.project_id = p.id AND sp.title = 'Skim ceiling');

INSERT INTO site_photos (project_id, title, taken_on, location_caption)
  SELECT p.id, 'Skim', DATE '2026-11-24', 'Attachment not recovered (metadata only)'
  FROM projects p
  WHERE p.project_name = 'Adrian'
    AND NOT EXISTS (SELECT 1 FROM site_photos sp WHERE sp.project_id = p.id AND sp.title = 'Skim');

-- Request identity lock-down: a share link now carries the recipient's own
-- name/email, set once by the owner at creation time, so every request
-- submitted through that link is attributed to a fixed identity rather than
-- free text the visitor could type. ADD COLUMN IF NOT EXISTS so this applies
-- to the already-live production schema, not just a fresh database.
ALTER TABLE project_share_links ADD COLUMN IF NOT EXISTS recipient_name TEXT;
ALTER TABLE project_share_links ADD COLUMN IF NOT EXISTS recipient_email TEXT;
ALTER TABLE project_requests ADD COLUMN IF NOT EXISTS requester_email TEXT;

-- Who performed a logged action (owner's email, or "name <email>" for a
-- stakeholder submission) — audit_events had no actor column before.
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS actor TEXT;
