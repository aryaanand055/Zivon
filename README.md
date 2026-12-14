# Zivon

Fitness studio platform: member website, admin/trainer portal, ZKTeco ADMS attendance and the entrance virtual gym display.

- `apps/api` NestJS API (ADMS, WebSocket, jobs)
- `apps/web` Next.js member site and admin portal
- `apps/display` Vite + React Three Fiber entrance display
- `packages/shared` shared types and rules
- `docs/planning` PRD, tech stack, data model, screens, build plan

## Run locally
```
cp .env.example .env
docker compose up -d db
pnpm install
pnpm dev:api   # http://localhost:4000/health
pnpm dev:web   # http://localhost:3000
pnpm dev:display
```
Build order: see `docs/planning/build-plan.md`.
