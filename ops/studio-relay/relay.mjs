// Zivon scanner relay. Runs on the studio PC.
// The eSSL/ZKTeco device can only talk plain HTTP; the Zivon cloud API is HTTPS only.
// This listens for the device's /iclock/* calls and forwards them to the cloud API.
// If the cloud is unreachable it answers 503 so the device keeps its scans and retries later.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
let cfg = {};
try { cfg = JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8")); } catch { /* use env */ }
const UPSTREAM = String(process.env.UPSTREAM ?? cfg.upstream ?? "https://zivon-api.onrender.com").replace(/\/$/, "");
const PORT = Number(process.env.RELAY_PORT ?? cfg.port ?? 4000);
if (!UPSTREAM.startsWith("https://")) { console.error("upstream must be an https:// address"); process.exit(1); }

const logFile = path.join(dir, "relay.log");
function log(...a) {
  const line = `${new Date().toISOString()} ${a.join(" ")}`;
  console.log(line);
  try {
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > 2_000_000) fs.renameSync(logFile, logFile + ".old");
    fs.appendFileSync(logFile, line + "\n");
  } catch { /* logging must never stop the relay */ }
}

let lastOk = null;
const server = http.createServer(async (req, res) => {
  if (req.url === "/" || req.url === "/status") {
    res.writeHead(200, { "Content-Type": "text/plain" })
      .end(`Zivon scanner relay is running.\nForwarding to ${UPSTREAM}\nLast successful forward: ${lastOk ?? "none yet"}\n`);
    return;
  }
  if (!req.url?.startsWith("/iclock/")) { res.writeHead(404).end(); return; }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try {
    const up = await fetch(UPSTREAM + req.url, {
      method: req.method,
      headers: { "content-type": req.headers["content-type"] ?? "text/plain" },
      body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
      signal: AbortSignal.timeout(25_000),
    });
    const text = await up.text();
    if (up.status < 500) lastOk = new Date().toISOString();
    log(req.method, req.url.split("&")[0], "->", up.status);
    res.writeHead(up.status, { "Content-Type": up.headers.get("content-type") ?? "text/plain" }).end(text);
  } catch (e) {
    log(req.method, req.url.split("&")[0], "cloud unreachable:", e.message);
    res.writeHead(503, { "Content-Type": "text/plain" }).end("retry later");
  }
});
server.on("error", (e) => { log("fatal:", e.message); process.exit(1); });
server.listen(PORT, "0.0.0.0", () => log(`relay listening on :${PORT} -> ${UPSTREAM}`));
