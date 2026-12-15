import "reflect-metadata";
// Load the repo-root .env for local development (real deployments set env vars directly).
for (const p of ["../../.env", ".env"]) { try { process.loadEnvFile(p); } catch { /* not present */ } }

import { NestFactory } from "@nestjs/core";
import { configureApp } from "./configure";
import { AppModule } from "./app.module";

/** Refuse to start a production server with placeholder secrets or insecure cookies. */
function checkEnv() {
  const missing = ["DATABASE_URL", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"].filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`Missing environment: ${missing.join(", ")}`);
  const weak = (v?: string) => !v || v === "change-me" || v.length < 32;
  if (process.env.NODE_ENV === "production" && (weak(process.env.JWT_ACCESS_SECRET) || weak(process.env.JWT_REFRESH_SECRET)))
    throw new Error("JWT secrets must be random strings of at least 32 characters");
  if (process.env.JWT_ACCESS_SECRET === process.env.JWT_REFRESH_SECRET) throw new Error("Use different access and refresh secrets");
}

async function bootstrap() {
  checkEnv();
  const app = await NestFactory.create(AppModule);
  if (process.env.TRUST_PROXY === "true") app.getHttpAdapter().getInstance().set("trust proxy", 1); // set when behind Cloudflare Tunnel so rate limits see real client IPs
  app.enableShutdownHooks();
  configureApp(app);
  await app.listen(Number(process.env.API_PORT ?? 4000), "0.0.0.0");
}
bootstrap();
