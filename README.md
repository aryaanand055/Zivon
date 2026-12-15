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
