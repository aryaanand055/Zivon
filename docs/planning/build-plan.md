# Build plan: Zivon studio app (phase 1)

**Status:** Draft for Arya's review. Based on PRD v1.1, tech-stack, data-model, screens (all approved).
**Principle:** get the desk working first, then the member site and display, then the rewards layer. Each phase ends with something usable and testable at the studio. No time estimates yet because team size is unknown (see open questions).

## Phase 0: Setup and spikes
- Create the GitHub repo (monorepo: `web` Next.js, `api` NestJS, `display` Vite + R3F, `shared` types/rules). CI: lint, test, build.
- Studio PC: Docker Compose (Postgres, api, web), auto-start after power cut, static LAN IP, nightly `pg_dump` to R2 (30 days). Do a restore test once.
- Cloudflare Tunnel on the GoDaddy domain (move DNS to Cloudflare or delegate a subdomain).
- Spike 1: ADMS. Reuse the tested `zkteco-adms-server-main` code as reference and store raw scans from the real eSSL device in Postgres.
- Spike 2: display. 3D GLB character with swappable outfit and one animation in an isometric scene; test about 50 characters on the entrance PC's GPU.
- Pick the email provider and set SPF/DKIM.
- **Done when:** a real scan lands in the DB, a test character renders smoothly, backups run.

## Phase 1: Foundation
- Prisma schema from data-model v1.0, migrations, seed (settings, default rates, first admin).
- Person table, roles, JWT auth (cookies, refresh rotation), forced password change, email OTP reset (S1–S4).
- Settings (hours, holidays, GST, cooldown, session limit) and Packages with compatibility rules (B15, B23).
- Audit log from day one (every later feature writes to it).
- **Depends on:** Phase 0. **Done when:** admin and trainer can log in and manage packages and settings.

## Phase 2: Front desk, subscriptions, payments
- Register client wizard with consent, duplicate checks, device user ID mapping (B3, B4, B6).
- New membership with discounts and compatibility checks, subscription lifecycle (B7, B8).
- Record payment, part payments (activate at 50%), void, refund, GST invoice PDF with `ZIV-2026-27-00001` numbering, email and resend (B9–B11).
- **Depends on:** Phase 1. **Done when:** staff can register, sell, take payment and email a valid GST invoice, with no biometrics involved yet.

## Phase 3: Attendance
- ADMS module in the API: raw events first, then processing (dedupe, cooldown, check-in/out toggle, auto-close, flags, staff routing).
- Scan outcomes by status, PT session deduction (one per day), corrections with impact preview (B12–B14).
- Admin dashboard with live feed and flagged scans (B1), trainer dashboard (B2).
- Streak and XP hooks stay stubbed until Phase 6.
- **Depends on:** Phases 0 and 2. **Done when:** real scans from the studio device become correct attendance and PT sessions.

## Phase 4: Member website (core)
- Home, attendance, membership view with receipts, packages, profile and privacy, body measurements, notifications and email preferences (A1, A4, A6, A9, A10, A16–A18).
- Responsive, installable later as a PWA.
- **Depends on:** Phases 2–3. **Done when:** a member can log in and see their own visits, membership and invoices.

## Phase 5: Virtual gym display
- Display page with device-token link (regenerable in Settings), WebSocket feed, entrance/departure animations, staff look and tag, discreet notices, rebuild on reconnect, second floor and panning, idle interactions, milestone celebration hook.
- Ships with one or two default characters and basic entrance/departure animations. Wardrobe comes in Phase 6.
- **Depends on:** Phases 0 (spike) and 3, plus **character assets chosen** (open question). **Done when:** a scan at the door makes a character walk in on the entrance screen.

## 🚀 Soft launch (after Phase 5)
Import existing members (after the build, as agreed), train staff, run a trial week with the old process in parallel, then go live. This delivers the launch requirements: registration, memberships, GST invoicing, biometric attendance and the virtual gym. Rewards arrive as updates.

## Phase 6: Gamification
- XP, coins, levels, achievements, streak engine (Monday–Sunday, 5 days, 2 freezes, holiday freeze), weekly rollover job, reversal on corrections.
- Character, wardrobe and inventory, digital store with limited stock and gating, store admin, rewards settings (A2, A3, A5, A11, A12, B16, B17).
- **Depends on:** Phase 5 and the full asset set.

## Phase 7: Friends, leaderboards, challenges
- Name search, requests, friend profiles, leaderboards (visits, XP, streak; weekly/monthly), admin challenges locked after start (A7, A8, A8b, A14, B18).

## Phase 8: Merchandise and redemptions
- Products, variants, stock history, coin redemption with stock reservation, order queue, one-step "Record sale" with GST receipt (A13, A15, B20).

## Phase 9: Staff, reports, announcements
- Staff management and staff attendance tab, announcements, predefined reports with PDF/XLSX export and scheduled weekly/monthly emails to admins (B19, B21, B22).

## Phase 10: Hardening (runs through the end)
- Backup restore drill monthly, load test (about 500 users, 200 scans/day), security pass (rate limits, ADMS locked by device serial), UPS and power-cut test, monitoring and uptime alert for the studio PC.

## Dependency summary
`0 → 1 → 2 → 3 → 4`, with `5` needing 3 plus the assets. `6 → 7 → 8` follow 5. `9` can run any time after 3. Phases 4 and 5 can be built in parallel by two people.

## Suggestions to keep it lean
- Phases 7–9 are post-launch; none block opening day.
- Reports: start with revenue, GST register, memberships and attendance; add the rest when asked.
- Keep scheduled reports last.

## Open questions
1. How many people are building, and what is each person's strongest area? This sets the timeline and whether 4 and 5 run in parallel.
2. Character assets: which source and format (GLB with animations)? Phase 5 depends on a first set.
3. Studio PC: is there a dedicated mini PC and a UPS, or will the daily-use PC run the server? Phase 0 depends on this.
4. Email provider: Amazon SES or Brevo?
5. Soft launch cut: are you happy launching with a basic display and no rewards, or should the wardrobe and XP be ready first?
6. Do you want me to set up the GitHub repo and the monorepo skeleton (Phase 0) next? I need a repository connected to start.
