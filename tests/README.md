# Automated tests

Two layers, both run against a **disposable, local Postgres database** —
never the real Neon production/preview databases.

- `tests/unit/` — Vitest, pure functions only (no I/O): `lib/financials.ts`,
  `lib/csv.ts`, `lib/importConfig.ts`, `lib/recordTypes.ts`.
- `tests/integration/` — Vitest, exercises the real business logic in
  `lib/actions.ts`, `lib/auth.ts`, `lib/share.ts`, and the
  `/api/import/preview` route handler against a real local Postgres
  database. `next/headers`, `next/navigation` and `next/cache` are mocked
  (see `tests/setup/nextMocks.ts`) so these run without a live Next.js
  server.
- `tests/e2e/` — Playwright, drives the real app (via `next dev`) in a
  headless Chromium browser: login, project + all 8 record types CRUD,
  contacts/suppliers CRUD and linking, share links + the public share page
  (including a byte-level check that financial fields are absent from the
  HTML, not just hidden by CSS), request submission and identity locking,
  manual requests and their audit trail, CSV import, ZIP/CSV export, team
  account management, and mobile-viewport rendering.

## One-time local setup

The suite needs a Postgres server reachable at `127.0.0.1:5432`. In this
sandbox that's the pre-installed `postgresql-16` service:

```bash
service postgresql start
sudo -u postgres psql -c "CREATE ROLE him_test LOGIN PASSWORD 'him_test_pw';"
sudo -u postgres psql -c "CREATE DATABASE him_crm_test OWNER him_test;"
sudo -u postgres psql -d him_crm_test -c "CREATE EXTENSION IF NOT EXISTS pgcrypto;"
```

(In CI, `.github/workflows/test.yml` spins up an equivalent throwaway
`postgres:16` service container instead.)

Both test runners default to
`postgres://him_test:him_test_pw@127.0.0.1:5432/him_crm_test` (override with
`TEST_DATABASE_URL`). `tests/helpers/db.ts` and `tests/e2e/global-setup.ts`
both refuse to run against anything whose host isn't `127.0.0.1`/`localhost`,
as a safety net against ever pointing this suite at a real database.

## Running

```bash
npm test          # unit + integration (Vitest) — fast, no browser
npm run test:e2e  # end-to-end (Playwright, headless Chromium)
npm run test:all  # both, in order
```

`npm run test:e2e` starts its own `next dev` server on port 3100 (change via
`E2E_PORT`) pointed at the test database, with `OWNER_EMAIL`/`OWNER_PASSWORD`
set to `owner@test.local` / `owner-test-password-1` for bootstrapping the
first login, and `BLOB_READ_WRITE_TOKEN` explicitly cleared so any
accidental attachment-upload attempt fails loudly instead of reaching a real
Vercel Blob store (the e2e specs don't exercise file uploads for that
reason — attachment storage itself was covered in an earlier round).

Each full Playwright run truncates the test database and re-seeds it from
the migrations (`tests/e2e/global-setup.ts`), including dropping the
migration's own demo "Adrian" project so it doesn't interfere with
assertions — that row is schema seed data, not real customer data, and this
is always the disposable test database, never production or preview.
