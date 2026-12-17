# Operations runbook (studio PC)

## Health and monitoring
- `GET /api/health` is a plain "up" check. `GET /api/health/ready` also checks the database and shows when the entrance device was last seen (`deviceLastSeenAt`).
- Point a free uptime monitor (for example UptimeRobot or Better Stack) at `https://<your domain>/api/health/ready` and email Arya on failure. If the device has been silent for hours during opening time, check the device's network.

## Backups and restore drill
- `ops/backup.sh` writes a compressed `pg_dump` and removes copies older than 30 days; with `R2_BUCKET` set (and the `aws` CLI pointed at the R2 endpoint) it also uploads. Schedule it nightly (Windows Task Scheduler, or cron in the Postgres container).
- `ops/restore-drill.sh <backup>` restores into a throwaway database and compares row counts with the live one. Run it monthly and note the date.

## Load test
`DEVICE_SN=<registered serial> node ops/loadtest.mjs http://localhost:4000 <staff phone> <password>` simulates about 500 members plus bursts of device scans. It passes at p95 under 500 ms with no 5xx. On the build machine (single CPU, Postgres local) it did about 700 requests per second with p95 around 100 ms, far above the studio's load (about 500 users and 200 scans a day). Start the API with `THROTTLE_LIMIT=100000` for the test; the normal limit is 300 requests a minute per address.

## Security settings
- Production start refuses to run unless `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are different random strings of at least 32 characters (`openssl rand -hex 32`).
- Set `COOKIE_SECURE=true` once the site is served over HTTPS (Cloudflare Tunnel), and `TRUST_PROXY=true` so rate limits see real visitor addresses.
- Browser writes to `/api` from another site are refused (`ALLOWED_ORIGINS` lists extra allowed addresses). Login, change-password and reset have their own tight rate limits.
- The device endpoint answers 404 to any serial number not registered in Settings.

## Power cuts and the UPS (to test on site)
1. Set the PC's BIOS to power on after AC loss, and set Windows to log in automatically.
2. Start the database and API at boot (Docker Desktop "start on login" with `restart: unless-stopped`, or a Windows service/Task Scheduler task running `pnpm --filter @zivon/api start`).
3. Drill: with the UPS connected, pull the wall plug, confirm the PC stays up and scans still arrive, then wait for shutdown and restore power. The site and device scans should return without anyone touching the PC. The device keeps scans while the server is down and sends them when it returns, so nothing is lost; the API stores each scan once.
Not yet tested on the real studio PC, UPS or device.

## Cloud deployment: scanner relay
The API runs on Render (HTTPS only) but the eSSL device speaks plain HTTP. Run `ops/essl-relay.mjs` on the studio PC
(`UPSTREAM=https://<render-url> RELAY_PORT=4000 node ops/essl-relay.mjs`; Node 20+), stop the local API first so port 4000 is free,
and keep the device pointed at the PC's address. If the cloud is down the relay returns 503 and the device keeps its scans.
