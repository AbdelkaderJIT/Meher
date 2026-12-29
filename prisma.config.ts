import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";
import { urlDirecte } from "./src/lib/url-base";

if (existsSync(".env")) process.loadEnvFile(".env"); // does not override variables already set

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Read directly: "prisma generate" must work without a database.
  datasource: { url: urlDirecte(process.env.DATABASE_URL ?? "") },
});
