// Plain-HTTP relay for the eSSL/ZKTeco device.
// The device can only speak HTTP; the cloud API is HTTPS-only. This script runs on the studio PC,
// listens for the device's /iclock/* calls and forwards them unchanged to the cloud API.
// If the cloud is unreachable it answers 503, so the device keeps its scans and retries later.
//
//   UPSTREAM=https://zivon-api.onrender.com RELAY_PORT=4000 node ops/essl-relay.mjs
import http from "node:http";

const UPSTREAM = (process.env.UPSTREAM ?? "").replace(/\/$/, "");
const PORT = Number(process.env.RELAY_PORT ?? 4000);
if (!UPSTREAM.startsWith("https://")) { console.error("Set UPSTREAM to the cloud API's https:// address"); process.exit(1); }

const log = (...a) => console.log(new Date().toISOString(), ...a);

http.createServer(async (req, res) => {
  if (!req.url?.startsWith("/iclock/")) { res.writeHead(404).end(); return; }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  try {
    const up = await fetch(UPSTREAM + req.url, {
      method: req.method,
      headers: { "content-type": req.headers["content-type"] ?? "text/plain" },
      body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
      signal: AbortSignal.timeout(25_000),
    });
    const text = await up.text();
    log(req.method, req.url.split("&")[0], "->", up.status);
    res.writeHead(up.status, { "Content-Type": up.headers.get("content-type") ?? "text/plain" }).end(text);
  } catch (e) {
    log(req.method, req.url.split("&")[0], "cloud unreachable:", e.message);
    res.writeHead(503, { "Content-Type": "text/plain" }).end("retry later");
  }
}).listen(PORT, "0.0.0.0", () => log(`eSSL relay on :${PORT} -> ${UPSTREAM}`));
