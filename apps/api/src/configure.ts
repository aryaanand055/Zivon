import { INestApplication } from "@nestjs/common";
import cookieParser from "cookie-parser";
import express, { NextFunction, Request, Response, text } from "express";
import { existsSync } from "fs";
import { join } from "path";

/** Shared by main.ts and the e2e tests. */
export function configureApp(app: INestApplication) {
  app.use(securityHeaders);
  app.use(sameOriginWrites);
  // The ZKTeco device talks to /iclock/* without the /api prefix and posts plain text.
  app.setGlobalPrefix("api", { exclude: ["iclock/(.*)"] });
  app.use("/iclock", text({ type: () => true, limit: "2mb" }));
  app.use(cookieParser());
  // The entrance screen: the built display app, served from here so the studio PC needs nothing else.
  // /display/<token> is the page (the token is checked by the data calls, not here); assets sit under /display-static.
  const dist = join(__dirname, "../../display/dist");
  if (existsSync(join(dist, "index.html"))) {
    app.use("/display-static", express.static(dist, { maxAge: "1h", index: false }));
    app.getHttpAdapter().get("/display/:token", (_req: unknown, res: { setHeader(k: string, v: string): void; sendFile(p: string): void }) => {
      res.setHeader("Cache-Control", "no-store"); res.sendFile(join(dist, "index.html"));
    });
  }
  // The web app proxies /api to this server, so cookies stay same-origin; CORS stays closed.
}

/** Basic hardening headers. The entrance screen is served from here and needs inline styles plus WebGL workers/blobs. */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.removeHeader("X-Powered-By");
  next();
}

/**
 * Cookies are SameSite=Lax; on top of that, browser writes to /api from another site are refused.
 * Requests with no Origin header (the ADMS device, curl, server-to-server) are not browsers and pass.
 * Set ALLOWED_ORIGINS (comma separated) when the member site is served on more than one address.
 */
export function sameOriginWrites(req: Request, res: Response, next: NextFunction) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method) || !req.path.startsWith("/api")) return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  const host = req.headers["x-forwarded-host"] ?? req.headers.host;
  const allowed = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  try {
    if (new URL(origin).host === host || allowed.includes(origin)) return next();
  } catch { /* fall through */ }
  res.status(403).json({ message: "Cross-site request refused", code: "BAD_ORIGIN" });
}
