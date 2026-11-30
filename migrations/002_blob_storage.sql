-- Round 3: migrate file attachments off bytea-in-Postgres onto Vercel Blob
-- storage. Adds a nullable *_url column next to every existing attachment
-- column (one per attachment-bearing table / record type). The legacy
-- bytea columns (attachment_data / photo_data / logo_data) are deliberately
-- left in place and unused going forward — see PLAN.md for why they were
-- not dropped after the backfill (not yet verified safe to remove on both
-- environments at the time this migration was written).

ALTER TABLE quotations       ADD COLUMN IF NOT EXISTS attachment_url TEXT;
ALTER TABLE stage_payments    ADD COLUMN IF NOT EXISTS attachment_url TEXT;
ALTER TABLE documents         ADD COLUMN IF NOT EXISTS attachment_url TEXT;
ALTER TABLE site_photos       ADD COLUMN IF NOT EXISTS attachment_url TEXT;
ALTER TABLE communications    ADD COLUMN IF NOT EXISTS attachment_url TEXT;

-- Request photos (project_requests.photo_data) and the company logo
-- (company_branding.logo_data) use their own column names, not the shared
-- attachment_name/mime/data convention, so they each get their own *_url.
ALTER TABLE project_requests  ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE company_branding  ADD COLUMN IF NOT EXISTS logo_url TEXT;
