import { INestApplication } from "@nestjs/common";
import cookieParser from "cookie-parser";
import { text } from "express";

/** Shared by main.ts and the e2e tests. */
export function configureApp(app: INestApplication) {
  // The ZKTeco device talks to /iclock/* without the /api prefix and posts plain text.
  app.setGlobalPrefix("api", { exclude: ["iclock/(.*)"] });
  app.use("/iclock", text({ type: () => true, limit: "2mb" }));
  app.use(cookieParser());
  // The web app proxies /api to this server, so cookies stay same-origin; CORS stays closed.
}
