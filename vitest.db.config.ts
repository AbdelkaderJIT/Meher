import { defineConfig } from "vitest/config";
import base from "./vitest.config";

// Tests that need the local PostgreSQL ("npm run db:up"). One shared database.
export default defineConfig({ ...base, test: { include: ["tests/db/**/*.test.ts"], environment: "node", fileParallelism: false, testTimeout: 60_000, hookTimeout: 60_000, env: { DATE_SIMULEE: "" } } });
