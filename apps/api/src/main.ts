import "reflect-metadata";
// Load the repo-root .env for local development (real deployments set env vars directly).
for (const p of ["../../.env", ".env"]) { try { process.loadEnvFile(p); } catch { /* not present */ } }

import { NestFactory } from "@nestjs/core";
import { configureApp } from "./configure";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  await app.listen(Number(process.env.API_PORT ?? 4000), "0.0.0.0");
}
bootstrap();
