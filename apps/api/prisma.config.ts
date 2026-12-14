import { defineConfig } from "prisma/config";

// DATABASE_URL comes from the repo-root .env (loaded by `dotenv -e ../../.env --` in the db:* scripts).
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
