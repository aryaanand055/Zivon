// Load test for the studio PC. Usage: node ops/loadtest.mjs [baseUrl] [phone] [password]
// Simulates ~500 members hitting the member API plus a burst of ADMS scans (set DEVICE_SN to a registered serial).
// Targets from the PRD: ~500 users/day, ~200 scans/day. Passes when p95 < 500 ms and there are no 5xx.
const base = process.argv[2] ?? "http://localhost:4000";
const phone = process.argv[3], pw = process.argv[4];
const SN = process.env.DEVICE_SN;
const lat = []; let errors = 0, fivexx = 0;
async function timed(url, init) {
  const t = performance.now();
  try { const r = await fetch(url, init); lat.push(performance.now() - t); if (r.status >= 500) fivexx++; return r; }
  catch { errors++; }
}
const pct = (p) => lat.slice().sort((a, b) => a - b)[Math.floor(lat.length * p)]?.toFixed(0);
let cookie = "";
if (phone) {
  const r = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: phone, password: pw }) });
  cookie = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  if (!r.ok) { console.error("login failed", r.status); process.exit(1); }
}
const N = 500, CONC = 25;
let i = 0;
async function worker() {
  while (i++ < N) {
    await timed(`${base}/api/health/ready`);
    if (cookie) await timed(`${base}/api/me`, { headers: { cookie } });
    if (SN && i % 2 === 0) {
      const ts = new Date(Date.now() + i * 1000).toISOString().slice(0, 19).replace("T", " ");
      await timed(`${base}/iclock/cdata?SN=${SN}&table=ATTLOG`, { method: "POST", headers: { "content-type": "text/plain" }, body: `${9000 + (i % 200)}\t${ts}\t0\t1\t0\t0` });
    }
  }
}
const t0 = performance.now();
await Promise.all(Array.from({ length: CONC }, worker));
const secs = (performance.now() - t0) / 1000;
console.log(`${lat.length} requests in ${secs.toFixed(1)}s (${(lat.length / secs).toFixed(0)} req/s), concurrency ${CONC}`);
console.log(`p50 ${pct(0.5)} ms, p95 ${pct(0.95)} ms, p99 ${pct(0.99)} ms, network errors ${errors}, 5xx ${fivexx}`);
process.exit(fivexx || errors || Number(pct(0.95)) > 500 ? 1 : 0);
