# Run Zivon on your Windows PC (development)

One-time installs: Node.js 22 (nodejs.org), Git, Docker Desktop, then in PowerShell `corepack enable` (gives you pnpm).

```powershell
cd "C:\Users\aryaa\OneDrive\Desktop\Zivon Software"
git pull                                  # latest main (or the branch you want to test)
copy .env.example .env                    # then open .env and set:
#   SEED_ADMIN_PHONE=<your 10 digit phone>, SEED_ADMIN_EMAIL=<your email>
#   JWT_ACCESS_SECRET and JWT_REFRESH_SECRET = two different long random strings
docker compose up -d db                   # Postgres
pnpm install
pnpm --filter @zivon/shared build
pnpm --filter @zivon/api db:migrate       # creates the tables
pnpm --filter @zivon/api db:seed          # creates your admin (default password ZIVON + last 4 digits of the phone, change at first login)
pnpm --filter @zivon/display build        # entrance screen, served by the API
```

Then open three PowerShell windows in that folder:
```powershell
pnpm dev:api     # http://localhost:4000/api/health/ready
pnpm dev:web     # http://localhost:3000
```
Log in at http://localhost:3000/login. The entrance screen link is under Settings > Entrance screen (looks like http://localhost:3000/display/<token>).

Optional demo data (development only, never on the real database): `node ops/demo-seed.mjs http://localhost:4000 <admin login> <admin password>` adds 12 members, packages, payments and a morning of scans, so every screen has something to show.

To look at the phone layout, press F12 in Chrome and click the phone icon (device toolbar).
