import { execSync } from "node:child_process";
import { COMPTE_TEST } from "../../playwright.config";
import { baseDeTest, vider } from "../base";

export default async function preparation() {
  const env = {
    ...process.env,
    DATABASE_URL: process.env.TEST_DATABASE_URL,
    COMPTE_EMAIL: COMPTE_TEST.email,
    COMPTE_MOT_DE_PASSE: COMPTE_TEST.motDePasse,
  };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  execSync("npx tsx scripts/creer-compte.ts", { env, stdio: "pipe" });
  // The test database keeps its data between runs.
  const base = baseDeTest();
  await vider(base);
  await base.$disconnect();
}
