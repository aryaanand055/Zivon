# Tech stack decision — Zivon fitness studio platform

**Status:** Decided by Arya on 2026-12-14: TypeScript, Next.js, NestJS (Node), PostgreSQL, Three.js display (3D models, isometric camera), Supabase Postgres, Cloudflare R2, managed cloud hosting, existing GoDaddy domain. Still open: exact API host (Fly.io vs small VPS), email provider, character asset source. Based on PRD v1.1.
**Principles:** one studio, ~200 check-ins/day, ~500 peak web users/day, in-house team, so pick boring, few moving parts, one language.

## Recommendation

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript everywhere | One language for website, API, ADMS endpoint and the display. Easiest for a small in-house team to hire for and share code (types, XP/streak rules). |
| Member + admin web | Next.js (React) + Tailwind | Two portals in one app, role-based routes. Mature, easy to hire for. |
| API / business logic | NestJS (Node) | Structured modules fit the PRD (subscriptions, payments, attendance, rewards). Also hosts the ADMS endpoints and WebSocket. |
| Database | PostgreSQL (Supabase managed) | Money, GST invoice numbers, audit logs and reversals need transactions and constraints. Handles this load trivially. ORM: Prisma. |
| Background jobs | pg-boss (jobs stored in Postgres) | Streak weekly rollover, auto-close sessions, expiry reminders, scheduled reports, email retries. No Redis needed. |
| Realtime to display | WebSocket (NestJS gateway) | Pushes check-in/out events to the entrance screen. Display rebuilds from active sessions on reconnect (PRD 7). |
| Virtual gym display | Separate static web page (Vite + React Three Fiber (React renderer for Three.js) with drei helpers, fixed isometric orthographic camera, 3D GLB models from R2) opened full-screen in Chrome kiosk mode on the entrance PC | 3D characters with outfit swaps and animations, many characters, second-floor panning, runs from existing licensed assets. No native app needed. |
| ZKTeco ADMS | Re-implement as a NestJS module (protocol is simple HTTP: /iclock/cdata, getrequest) using Arya's existing server code as reference | Keeps one deployable. Raw events are stored first, then processed (dedupe, cooldown, rules), so nothing is lost. |
| GST invoice PDF | Server-side HTML template to PDF (Playwright/Chromium or pdfmake), stored and emailed | Needs CGST/SGST layout and numbering ZIV-2026-27-00001, generated from a DB sequence per financial year. |
| Reports export | exceljs (XLSX) + same PDF pipeline | |
| Email | Transactional email provider via SMTP/API (Amazon SES or Brevo) | Reset/OTP, receipts, reminders. Needs SPF/DKIM on the studio domain. |
| File storage | Cloudflare R2 (S3-compatible) | Profile photos, invoices, character assets, DB backups. |
| Auth | JWT: 15-minute access token + rotating refresh token (hashed in DB), both in httpOnly secure cookies; argon2 password hashing, role guards, rate limiting. Admin and staff actions re-check account status in the DB, so blocks bite immediately where it matters (decision by Arya 2026-12-14; sessions were the alternative) | Matches phase 1: password only, no 2FA. |
| Hosting | One VPS, Docker Compose (web, api, db, reverse proxy Caddy for HTTPS) | Sized for this load; see open question. |
| Backups | Nightly pg_dump to object storage, keep 30 days | Matches PRD 6. Test restore monthly. |
| CI / repo | GitHub, GitHub Actions (lint, test, build), monorepo | |

## Why not the alternatives
- **Django / Laravel / Rails:** all fine and faster for CRUD admin screens, but the display and website are JS anyway, so you would run two languages. Choose one of these instead if the team already knows it well and not TypeScript.
- **Firebase / Supabase (BaaS):** ADMS push, GST numbering, and reversal rules are custom server logic. Also the PRD says built fully in-house.
- **Microservices / Kubernetes:** unjustified at this scale.
- **Native mobile / Flutter / React Native:** out of phase 1 scope (web only). The Next.js site should be responsive and installable as a PWA later.
- **Unity/Godot for the display:** heavier to deploy; a browser page on the entrance PC is simpler and updates with the site.

## Key risk to settle early
The ZKTeco device pushes to a plain HTTP URL. Hosting location decides how that works:
- **Cloud server:** device needs internet and the server needs a public HTTP port for ADMS (restrict by device serial and IP/rate limit; some firmware cannot do HTTPS). Studio internet outage means scans are buffered on the device and delivered later (device keeps logs), but the display would lag.
- **Studio-local server (mini PC on the LAN):** ADMS stays on the LAN, display is instant and works offline; but needs UPS, backups off-site, and remote access for the members' website (tunnel or port forward).

## Domain (decided)
Arya already owns a domain at GoDaddy and it will be used. Keep GoDaddy as registrar and just edit DNS records: `www`/app subdomain (e.g. app.<domain>) pointing to the server, a separate subdomain for the ADMS endpoint if the device can use a hostname, and SPF/DKIM/DMARC records for email sending. Free HTTPS certificates come from Caddy (Let's Encrypt). Do not buy GoDaddy hosting or email add-ons; they are not needed.

## Hosting leaning (Arya, 2026-12-14): managed cloud, not a raw server
Arya prefers a Vercel-style managed platform over running a VPS. Constraint found: Vercel functions are serverless, so they cannot hold WebSockets (display feed), run always-on jobs, or reliably accept the device's ADMS pushes (plain HTTP on 80 or a custom port on some firmware; Vercel serves HTTPS only). Proposed split:
- Next.js website on Vercel (or the same platform as the API).
- NestJS API (ADMS endpoints, WebSocket, pg-boss jobs) as an always-on container on Railway, Render or Fly.io, plus managed Postgres (Neon, Supabase or the platform's own) with automated backups kept 30 days.
- To verify in an early spike: whether the studio's ZKTeco firmware can push to an HTTPS URL. If not, the ADMS endpoint needs a platform that exposes plain HTTP or a TCP port (Fly.io does; a tiny VPS also works).

## Device facts (Arya, 2026-12-14)
Device: eSSL MB160+ID. It accepts a domain name for the server but has **no HTTPS option**, so ADMS traffic is plain HTTP. Plan: a dedicated subdomain (e.g. device.<domain>) via GoDaddy DNS pointing to the API host, serving plain HTTP for `/iclock/*` only, locked down by device serial number, rate limiting and an allow-list of the studio's IP if it is static. Everything else (website, admin, API for browsers) stays HTTPS. Hosting must therefore expose plain HTTP: Fly.io or a small VPS, not Vercel for the API.

## Display renderer and storage (Arya, 2026-12-14)
Vision: top-down isometric virtual gym with lively characters moving about and interacting. Storage: Cloudflare R2 for 3D models, images, invoices and backups; Supabase as managed Postgres (database only, NestJS keeps its own auth; add own nightly dump to R2 for the 30-day backup rule; use the paid plan in production).
Renderer depends on the asset format:
- **3D models (GLB):** Three.js with a fixed orthographic camera gives the isometric look. Outfit and accessory swaps, many animations and any viewing angle come cheaply. Recommended given the wardrobe/unlockables system.
- **2D sprites:** PixiJS. Light, but every outfit x animation x direction needs its own art, which multiplies quickly for customisable characters.
Renderer: React Three Fiber chosen over vanilla Three.js (same engine; fits the React team and shares code with the website). Keep per-frame character movement inside useFrame/refs, not React state, and use a small store (zustand) for check-in events.
Display PC needs a modest GPU either way; test with ~50 characters.

## Hosting decision update (Arya, 2026-12-14): run on the PC at the studio, for now
Assumption for phase 1: everything runs on a PC at the studio via Docker Compose: Next.js web, NestJS API (incl. ADMS and WebSocket), PostgreSQL (local, replacing Supabase), and the display page served on the LAN. Device talks plain HTTP to the PC's LAN address (domain name not needed on LAN). Members reach the website through a free Cloudflare Tunnel on the GoDaddy domain (needs the domain's DNS on Cloudflare, or a subdomain delegated). Cloudflare R2 still holds 3D models and nightly off-site database dumps (30 days). Vercel and Fly.io not needed for now; code stays host-agnostic so it can move to Fly.io or a VPS later.
Requirements on the PC: always on, auto-start after power cut, UPS, static LAN IP, Windows update restarts controlled, WSL2/Docker or Linux. A dedicated mini PC is safer than a daily-use PC. Supabase is no longer planned.

## Open questions
1. Hosting: cloud VPS vs studio-local server (see above).
2. Which language is the existing ADMS server written in, and does the team have a stronger language preference?
3. Email provider (domain is settled: Arya already owns one at GoDaddy).
4. Character asset source (PRD open item), which affects the display renderer details.

## Next steps once confirmed
Repo setup and monorepo skeleton, data model (ERD) from PRD sections 3-5, ADMS spike against the real device, then follow the PRD build order.
