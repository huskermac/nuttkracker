# Phase 0 runbook: accounts, hosting and SMS registration

Steps that need Steve's accounts, in order. Each says what it does and why.
Claude can drive any browser step in the Claude desktop app while you watch,
or you can click through yourself.

Status (2026-12-18): GitHub repo ✅ · support@ forwarding ✅ · Railway production (web, worker, Postgres, US East) ✅ ·
Infisical production sync ✅ · Clerk development app ✅ (invite-only, 2FA required, Google and Apple on) ·
Steve signed in on desktop ✅ · Sentry code ✅ (needs a DSN) · staging environment ✅ (web-staging-a67ad130.up.railway.app) ·
Wait for CI on production web ✅ (needs Railway's updated GitHub permissions accepted) · Railway Pro + PITR on production Postgres ✅ (2026-12-19; WAL archive bucket in US East, daily/weekly/monthly volume snapshots) · nuttkracker.com live with HTTPS ✅ (2026-12-19) · Clerk production, Twilio ⏳

---

## 1. Porkbun: email forwarding for support@nuttkracker.com (5 min, free)

**Why:** the Privacy, Terms and SMS pages list support@nuttkracker.com as the
contact. Carriers check that it is real during SMS review.

1. Porkbun → Domain Management → nuttkracker.com → **Email** → Email Forwarding.
2. Forward `support@nuttkracker.com` to your personal inbox.

## 2. Railway: project, database, services (20 min, about $5–10/month)

**Why:** hosts the web app, the worker and Postgres in one place, with separate
staging and production copies so changes are tried before they reach real data.

1. New Project → **Deploy from GitHub repo** → `huskermac/nuttkracker`. Rename the service `web`.
   - Settings: build, pre-deploy, start and health check as in the README's Deployment table; region US East.
2. In the same project: **+ New → Database → PostgreSQL**. Keep the name `Postgres`.
   - Backups tab → **Enable PITR** (point-in-time recovery: restore to any moment in the last ~4 weeks).
3. **+ New → GitHub Repo** → same repo again, rename it `worker`.
   - Settings: build `npm run build:node`, start `npm run start:worker`; region US East.
   - No public domain for the worker.
4. Variables (set on both `web` and `worker`). These are Railway references, so they stay in Railway rather than Infisical:
   ```
   DATABASE_URL     = ${{Postgres.DATABASE_URL}}
   ```
   The app role's password is derived from it, so there is no separate database secret.
   Every other secret comes from Infisical (step 3).
5. Environments: project settings → **Environments → New → Duplicate production** as `staging`.
   Staging gets its own database, so test data never touches real data.
6. `web` → Settings → Networking → **Generate Domain** (temporary `*.up.railway.app` address for testing).

## 3. Infisical: secrets (15 min, free tier)

**Why:** one place to store and rotate keys. Infisical pushes them into Railway,
so no secret is ever typed into code or the repository.

1. Sign up at infisical.com → New Project `nuttkracker`, with environments `staging` and `prod`.
2. Add secrets in each environment:
   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | from Clerk (Claude supplies) |
   | `NEXT_PUBLIC_CLERK_SIGN_IN_URL` / `_SIGN_UP_URL` | `/sign-in` / `/sign-up` |
   | `OWNER_EMAIL` | the email you will sign in with |
   | `HOUSEHOLD_TIME_ZONE` | e.g. `America/Chicago` |
   | `NEXT_PUBLIC_SITE_URL` | `https://nuttkracker.com` (prod), Railway staging URL (staging) |
   | `NEXT_PUBLIC_OPERATOR_NAME` | your legal name as registered with Twilio |
   | `SMS_PROVIDER`, `EMAIL_PROVIDER` | `console` until Phase 1 |
3. Railway → project → Settings → **Tokens** → create a **project token** for the environment
   (production: `infisical-sync`). Not an account or workspace token: Infisical's "Project Token"
   connection only accepts project tokens, and a project token can touch only this one project.
4. Infisical → Integrations → **App Connections → Railway**, method **Project Token**, paste it.
5. **Secret Syncs → Add Sync → Railway**: source `Production`, path `/` → project NuttKracker,
   environment `production`, service `web`. Done 2026-12-18 as `railway-nuttkracker-prod`.
   - Initial sync behavior: **Overwrite Railway**, with **Prevent secret deletion ON**. Infisical's
     values win for keys it holds, and it never deletes keys it doesn't know, so Railway-only values
     such as `DATABASE_URL=${{Postgres.DATABASE_URL}}` survive (checked after the first sync).
   - Auto-sync ON. Each change makes Railway redeploy `web` automatically (about 2 minutes).
   - Repeat for `staging` with its own project token. The worker needs no Infisical secrets today.

## 4. Sentry: error alerts (10 min, free tier)

**Why:** you hear about a failure (a reminder that didn't send) before you miss a bill.
The SDK is already in the code and switches on when the DSN is set.

1. Sign up at sentry.io (free Developer plan), create a **Next.js** project named `nuttkracker`.
2. Copy the project's **DSN** (Settings → Client Keys). It is public by design, not a secret.
3. Infisical `Production` (and later `Staging`): add `NEXT_PUBLIC_SENTRY_DSN` = the DSN.
   Railway redeploys. Also add it to the Railway `worker` service's variables.
4. Optional, for readable stack traces: create an org auth token (scope: source map upload) and add
   `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` to Infisical. The token is a secret.
5. After the first worker heartbeat (top of the hour), Sentry → Crons shows `worker-heartbeat`.
   If the worker stops, Sentry emails you after two missed check-ins.

Privacy: no personal data is sent, session replay is off, and request bodies, cookies and query
strings are stripped before an event leaves the server.

## 5. Point nuttkracker.com at Railway (Porkbun DNS, 10 min)

**Why:** the app, its Privacy/Terms pages and sign-in must live on the real domain before SMS review.

1. ✅ (2026-12-18; DNS verified and certificate issued 2026-12-19) Railway `web` (production) → Networking → **Custom Domain** → `nuttkracker.com`, port 8080.
2. Porkbun → Domain Management → nuttkracker.com → **DNS**. Add exactly these two records:
   | Type | Host | Answer |
   | --- | --- | --- |
   | `ALIAS` | *(blank, the bare domain)* | `s9iq117y.up.railway.app` |
   | `TXT` | `_railway-verify` | `railway-verify=cb927e7d102ea0005e0e2fbdf51867465e550a0e53ebaa13545c673f80aef2be` |
   Railway asks for a CNAME at `@`; a CNAME isn't allowed on a bare domain, so Porkbun's `ALIAS` type does the same job.
   Delete Porkbun's default parking `ALIAS`/`CNAME`/`A` records for the bare domain and `*` if present.
   **Leave the `MX` and email-forwarding `TXT` records alone**: they deliver support@nuttkracker.com.
   (`www` can be added later the same way.)
3. Wait for Railway to show the certificate as issued (minutes to an hour).

## 6. Clerk production instance (15 min)

**Why:** the development instance shows a "development mode" banner and is not meant for real data.
Production needs DNS records so sign-in runs on your domain.

1. Claude creates the production instance for `nuttkracker.com` and copies the
   invite-only, two-factor, Google and Apple settings across.
   - **Google** (free): Google Cloud console → new project `NuttKracker` → OAuth consent screen
     (External, app name NuttKracker, support email, nuttkracker.com links to /privacy and /terms) →
     Credentials → OAuth client (Web). Clerk shows the redirect URI to paste. Steve pastes the client
     ID and secret into Clerk's Google settings.
   - **Apple** (needs the Apple Developer Program, $99/year): Certificates, IDs & Profiles → an App ID
     with Sign in with Apple → a **Services ID** (e.g. `com.nuttkracker.web`) with the domain and the
     return URL Clerk shows → a **Key** with Sign in with Apple. Steve enters the Services ID,
     Team ID, Key ID and the key file's contents in Clerk's Apple settings.
2. Clerk lists ~5 CNAME records (clerk., accounts., email DNS). Add them in Porkbun.
3. Claude puts the production keys into Infisical `prod`.
4. **First user:** the instance is invite-only, so even the owner needs an invitation. Clerk
   dashboard → Users → Invitations → Invite → the `OWNER_EMAIL` address. Open the email link and
   sign up (Google works from that page). Clerk then requires an authenticator app.
   Your first sign-in creates the household. Without an invitation, Google or Apple sign-in fails
   at the last step with no clear message (seen 2026-12-18 in the development instance).
5. Invite your wife from NuttKracker → Settings. She should **open the emailed invitation first**.
   If she uses Apple with "Hide My Email", Apple gives a relay address that won't match the invitation.
   Signing up from the invitation link, then connecting Apple or Google from her profile, avoids that.

**Phase 0 gate:** both of you sign in on phone and desktop and see the empty household.

## 7. Twilio Sole Proprietor registration (30 min of forms, ~$20 one-time, up to 5 business days)

**Why:** US carriers block automated texts from unregistered numbers. Do this only
after steps 1 and 5, because reviewers open the website and the SMS page.

1. Sign up at twilio.com, upgrade from trial (add payment).
2. Messaging → Regulatory compliance → **A2P 10DLC → Sole Proprietor**.
3. Brand: your legal name, address, personal mobile (Twilio texts a code; answer within 24 hours).
   Brand name: **NuttKracker**. Website: **https://nuttkracker.com**.
4. Campaign (copy exactly):
   - Use case: **Sole Proprietor** (account notifications).
   - Description: *"NuttKracker is a private household bill tracker. It sends due-date reminders for
     the household's own bills and notes between the two household members. Recipients are the
     household members only, who opt in on the app's Settings page."*
   - Sample message 1: `NuttKracker: Chase Visa ...1234, $85.00 is due Jan 12. Mark it paid at nuttkracker.com/app. Reply STOP to opt out.`
   - Sample message 2: `NuttKracker: Note from Steve: "Escrow changed on the mortgage, check the new amount." Reply STOP to opt out.`
   - Opt-in description: *"Household members sign in to the private app and opt in on the Settings page by
     entering their mobile number and checking an unchecked consent box. The consent text and program
     details are published at https://nuttkracker.com/sms. Privacy policy: https://nuttkracker.com/privacy.
     Terms: https://nuttkracker.com/terms."*
   - Opt-in keywords: START. Opt-out: STOP. Help: HELP.
   - Help message: `NuttKracker: bill reminders for your household. Email support@nuttkracker.com. Msg & data rates may apply. Reply STOP to cancel.`
   - Opt-out message: `NuttKracker: you are unsubscribed and will receive no more texts. Reply START to resubscribe.`
   - Message contents: no links to third parties, no phone numbers, no age-gated content.
5. Buy one local 10-digit number; Twilio attaches it to the campaign once approved.
6. Give Claude the Account SID, an API key, and the Messaging Service SID (they go into Infisical).

## Restoring the database (point-in-time recovery)

Railway Postgres (production) → **Backups** → Point-in-time recovery → pick the moment → **Restore to this moment**.
Railway restores into a **new** Postgres service and leaves the current one running, so a restore can be
checked before anything switches over. To switch: point `DATABASE_URL` on `web` and `worker` at the new
service, then redeploy. The migrate step re-derives the app role's password from the new `DATABASE_URL`.
Practise this once on staging before relying on it.
