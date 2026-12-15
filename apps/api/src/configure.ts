import { INestApplication } from "@nestjs/common";
import cookieParser from "cookie-parser";
import express, { text } from "express";
import { existsSync } from "fs";
import { join } from "path";

/** Shared by main.ts and the e2e tests. */
export function configureApp(app: INestApplication) {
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
