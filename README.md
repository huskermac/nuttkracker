# NuttKracker

A private, invitation-only web app for one household to track bills and debts,
mark each month's bills paid, and get text/email reminders before due dates.

The approved requirements and architecture live in the project's design doc.
This README covers how the code is organised and how to run it.

## How it fits together

| Piece | Where | What it does |
| --- | --- | --- |
| Web app | `src/app` (Next.js 16, TypeScript) | Pages, sign-in, settings. Installable to a phone home screen. |
| Worker | `src/worker` | Background jobs: reminder scans every 15 minutes (Phase 1 fills in the sending). |
| Job queue | pg-boss, in the `pgboss` schema of the same Postgres | Retries, schedules, dead-letter queue. No extra vendor. |
| Database | Postgres 16, schema in `src/db/schema.ts`, migrations in `drizzle/` | All data. Money in cents, APR in basis points. |
| Security layer | `drizzle/0001_security.sql` | Restricted app role, row-level security, cross-household foreign keys, audit triggers. |
| Notifier | `src/notify` | One interface for SMS / email / push; providers are swappable adapters. |
| Sign-in | Clerk | Invite-only, two-factor required (authenticator app or passkey), no SMS codes. |

### Household isolation, twice

1. App code reads data only through `withHousehold()` (`src/db/core.ts`), which
   tags each database transaction with the signed-in member's household.
2. Postgres row-level security enforces the same rule inside the database. The
   app connects as `nuttkracker_app`, which cannot bypass it. A query that
   forgets its filter still only sees its own household.

`tests/security.test.ts` proves this against a real database.

### Two database connections

- `DATABASE_URL`: the owner. Used only to run migrations and by the job queue.
- The restricted `nuttkracker_app` role, used for all household data. Its password
  is derived from `DATABASE_URL` (`src/db/app-url.ts`), so there is no extra secret
  to store or rotate; each deploy's migration step keeps it in sync.

## Local development

Requires Node 22 and Postgres 16.

```bash
cp .env.example .env      # fill in values
npm install
npm run db:migrate        # applies migrations, sets the app role's password
npm test                  # database security tests
npm run dev               # web app on http://localhost:3000
npm run dev:worker        # background worker
```

## Deployment (Railway)

Two services from this repo, plus Railway Postgres (all in US East):

| Service | Build | Pre-deploy | Start | Health check |
| --- | --- | --- | --- | --- |
| web | `npm run build` | `node dist/migrate.js` | `npm run start` | `/api/health` |
| worker | `npm run build:node` | none | `npm run start:worker` | none |

The pre-deploy migration means a failed migration stops the deploy and the old
version keeps serving. These settings live in the Railway dashboard for now;
Railway's older `railway.json` files are deprecated and closed to new services,
and moving them into Railway's Infrastructure-as-Code file is a later step.

Secrets live in Infisical and sync into Railway. See `docs/runbook-phase0.md`.

## Changing the schema

1. Edit `src/db/schema.ts`.
2. `npm run db:generate -- --name=<what-changed>` creates a migration in `drizzle/`.
3. Every new household table needs `household_id`, an RLS policy, grants and an
   audit trigger: add them in a custom migration (`npx drizzle-kit generate --custom --name=...`).
4. Add a test to `tests/security.test.ts`.
