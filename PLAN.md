# H.I.M Construction CRM — rebuild plan

Rebuilt per `SPEC.md`/`CLAUDE.md` from the owner's reconstruction brief (not committed to this repo — see `.gitignore`). Next.js 14 App Router + TypeScript + PostgreSQL (`pg`, raw SQL, no ORM) + Tailwind, deployed on the same Vercel project as the previous app, on a separate branch/Preview deployment only.

## Data model

UUID primary keys (`gen_random_uuid()`), `created_at`/`updated_at` timestamps on every table. `projects` is the hub; the 8 project-record tables (`enquiries`, `quotations`, `variations`, `stage_payments`, `tasks`, `documents`, `site_photos`, `communications`) each carry a `project_id` FK with `ON DELETE CASCADE`. `contacts` and `suppliers_trades` are independent registers; `project_contacts`/`project_suppliers` join tables exist in the schema for the "shared contacts/subcontractors" fields but the project create/edit form doesn't yet have UI to manage those associations (known gap, see below). `client_contact_id` on `projects` is nullable with `client_name` as the manual fallback, per spec. Attachments are stored as `bytea` directly on each record's row (`attachment_name`/`attachment_mime`/`attachment_data`), capped at 25MB, since no object storage is provisioned — same pragmatic call made for the earlier (separate) CRM feature in this session. `templates` and `company_branding` are standalone. `audit_events` logs create/update/status-change actions with entity type/id.

## Assumptions flagged (SPEC.md explicitly leaves these to the owner)

- **Pipeline value**: per project, an open (Draft/Sent) quotation's value is preferred over the enquiry's estimate if both exist, so the same opportunity isn't double-counted; "open" enquiry = status `New`. See `lib/financials.ts` doc comments.
- **Outstanding**: sum of `(stage_amount - amount_received)`, floored at 0 per stage, across all stage payments NOT in `Planned` status.
- **Overdue**: a non-planned stage payment with a positive remaining balance and a `due_date` in the past.
- **Delayed** (project list filter): a `Live` project with at least one overdue stage payment.
- **Follow-ups due**: a project whose `follow_up_date` is set and on/before today.
- **Duplicate project**: copies project fields only, not linked records (SPEC.md's own stated default).
- **Status option sets** per record type (e.g. enquiry New/Quoted/Won/Lost, quotation Draft/Sent/Accepted/Rejected, task Open/In progress/Done) are my own reasonable choices beyond the single default SPEC.md verifies for each type — confirm with the owner.
- **Auth**: single-owner email/password, session via a signed HttpOnly cookie (HMAC, not JWT/library), seeded from `OWNER_EMAIL`/`OWNER_PASSWORD` env vars on first run. Not multi-user, no roles. CLAUDE.md didn't specify a provider; this was picked as the lowest-maintenance option for a single-owner tool.

## Known gaps / not implemented (time-boxed build)

- **Project export is a structured text file, not a ZIP with attachments** (SPEC.md proposes ZIP) — no zip library wired up; attachment filenames are listed but binary data is not bundled into the export.
- **CSV import** (enquiries/projects/etc.) is not implemented — only export. SPEC.md's own acceptance checks list import/re-import as a requirement; this is the main unfinished item.
- **Shared contacts / subcontractors per project** (`project_contacts`/`project_suppliers` join tables) exist in the schema but have no UI yet to associate them from the project form.
- **Mobile responsiveness** has not been specifically tested (Tailwind's responsive utilities are used throughout, but no device testing was done in the time available).
- Search inputs on the Contacts/Suppliers/global-record list pages are visually present but **not yet wired to actually filter** (only the Projects register's search/filter is live).
- No automated tests were written.

## What was verified live (see final report for exact evidence)
