import { INestApplication } from "@nestjs/common";
import cookieParser from "cookie-parser";

/** Shared by main.ts and the e2e tests. */
export function configureApp(app: INestApplication) {
  app.setGlobalPrefix("api");
  app.use(cookieParser());
  // The web app proxies /api to this server, so cookies stay same-origin; CORS stays closed.
}
