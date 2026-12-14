# Zivon

Fitness studio platform: member website, admin/trainer portal, ZKTeco ADMS attendance and the entrance virtual gym display.

- `apps/api` NestJS API (ADMS, WebSocket, jobs)
- `apps/web` Next.js member site and admin portal
- `apps/display` Vite + React Three Fiber entrance display
- `packages/shared` shared types and rules
- `docs/planning` PRD, tech stack, data model, screens, build plan

## Run locally
```
cp .env.example .env            # set SEED_ADMIN_PHONE and SEED_ADMIN_EMAIL, and two long random JWT secrets
docker compose up -d db
pnpm install
pnpm --filter @zivon/shared build
pnpm --filter @zivon/api db:migrate   # create tables
pnpm --filter @zivon/api db:seed      # first admin (default password ZIVON + last 4 phone digits, changed at first login)
pnpm dev:api   # http://localhost:4000/api/health
pnpm dev:web   # http://localhost:3000  (proxies /api to the API)
pnpm dev:display
```
Tests: `pnpm --filter @zivon/api test` (needs the database running; uses the DATABASE_URL in `.env` and cleans up its own rows).
Build order: see `docs/planning/build-plan.md`.

## Phase 1 notes
- Auth: 15-minute access JWT and a rotating hashed refresh token, both in httpOnly cookies. Reusing an old refresh token revokes that login. Suspended or archived accounts get 403 `ACCOUNT_UNAVAILABLE`.
- Password-reset emails are queued in `email_outbox`; the sender job comes with the email provider (open question).
- Package rule locking ("locked once subscriptions depend on it") is wired to `PackagesService.inUse()`, which Phase 2 implements.

## Phase 2 notes
- Front desk: register client (consent, guardian for minors, duplicate checks), sell memberships (package rules, discounts, trainer), record part payments (activate at 50%), void, refund (cancels the membership), GST invoice PDFs numbered `ZIV-2026-27-00001` from a gap-free counter.
- Invoice PDFs are rendered from stored invoice rows on demand and written "Rs 1,234.00" (standard PDF fonts have no rupee glyph). Set the studio GSTIN and SAC in Settings before issuing real invoices.
- Invoice and receipt emails are queued in `email_outbox`; sending waits for the email provider.
- Membership statuses move scheduled -> active -> expired when read; a daily job takes over later.
- Not built yet: change package (B8), merchandise sale (Phase 8), credit notes for refunds.

## Phase 3 notes
- The entrance device (eSSL/ZKTeco, ADMS push) talks to the API directly over plain HTTP at `/iclock/cdata` on port 4000 (not through the web app). In Settings, add the device's serial number; scans from any other serial are refused. Point the device's cloud-server address at this computer.
- Every scan is stored first (unique per device, user and time), then processed: cooldown, check-in or check-out toggle, auto-close after the longest-visit limit, flags (outside opening hours, holiday, no active membership, suspended), staff routed to staff attendance. Fingerprint and face are treated the same. The device clock is read as IST unless the offset is changed in Settings.
- One session deduction per membership per day, from a scan or from staff. Removing or correcting a visit gives it back (`AttendanceService.recalcDay` is the one place that keeps a day consistent; XP, coins and streaks hook in there in Phase 6).
- `AttendanceEvents` is the in-process feed of accepted scans that the virtual gym display will subscribe to in Phase 5.
- Not built: no separate correction table (the audit log keeps who, when, why, before and after).
