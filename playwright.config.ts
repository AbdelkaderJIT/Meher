import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env")) process.loadEnvFile(".env");

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must point to a database whose name ends with _test.");
}

export const COMPTE_TEST = { email: "test@exemple.local", motDePasse: "mot-de-passe-de-test" };

// The tests run on the production build ("npm run build" first), on their own database.
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/preparation.ts",
  workers: 1, // one shared database
  reporter: [["list"]],
  use: { baseURL: "http://localhost:4300", locale: "fr-FR", timezoneId: "Africa/Tunis", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npx next start -H localhost -p 4300",
    url: "http://localhost:4300/connexion",
    // The example is tracked in January 2027: the tests pretend it is Wednesday the 13th.
    env: { DATABASE_URL: url, DATE_SIMULEE: "2027-01-13" },
    reuseExistingServer: false,
  },
});
