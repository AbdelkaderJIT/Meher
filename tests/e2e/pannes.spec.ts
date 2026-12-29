import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { COMPTE_TEST } from "../../playwright.config";
import { baseDeTest, vider } from "../base";

// A request that fails (network, server, database) shows a message and keeps the
// screen: not the error page of Next.js, which loses everything typed.

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const base = baseDeTest();
  await vider(base);
  await base.$disconnect();
  execSync("npx tsx scripts/exemple.ts charger", { env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL }, stdio: "pipe" });
});

// The next files expect an empty database.
test.afterAll(async () => {
  const base = baseDeTest();
  await vider(base);
  await base.$disconnect();
});

test.beforeEach(async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(COMPTE_TEST.email);
  await page.getByLabel("Mot de passe").fill(COMPTE_TEST.motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tableau de bord" })).toBeVisible();
});

const couper = (page: Page) => page.route("**/*", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
const message = (page: Page) => page.locator("main [role=alert]").filter({ hasText: "La demande n’a pas abouti" });
const ouvrirProjet = async (page: Page, onglet?: string) => {
  await page.goto("/projets");
  await page.getByRole("link", { name: "P-2027-001" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "P-2027-001" })).toBeVisible();
  if (onglet) await page.getByRole("navigation", { name: "Onglets du projet" }).getByRole("link", { name: onglet }).click();
};

test("formulaire : le message s’affiche et la saisie reste", async ({ page }) => {
  await ouvrirProjet(page, "Opérations");
  const f = page.getByRole("form", { name: "Ajouter une opération" });
  await f.getByLabel("Opération", { exact: true }).fill("Contrôle final");
  await f.getByLabel("Heures prévues").fill("2");
  await couper(page);
  await f.getByRole("button", { name: "Ajouter" }).click();
  await expect(message(page)).toBeVisible();
  await expect(f.getByLabel("Opération", { exact: true })).toHaveValue("Contrôle final");
});

test("boutons, affectation et glisser d’une opération", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 }); // the messages push the rows down
  await ouvrirProjet(page, "Opérations");
  await couper(page);
  const ligne = page.locator('tr[data-numero="10"]');
  await page.getByRole("button", { name: "Monter l’opération 20", exact: true }).click();
  await expect(message(page)).toHaveCount(1);
  await ligne.getByLabel("Machine de l’opération 10").selectOption("");
  await expect(message(page)).toHaveCount(2);
  const poignee = (await page.getByRole("button", { name: "Glisser l’opération 30", exact: true }).boundingBox())!;
  const cible = (await page.locator('tr[data-numero="10"]').boundingBox())!;
  await page.mouse.move(poignee.x + 4, poignee.y + 4);
  await page.mouse.down();
  await page.mouse.move(cible.x + 60, cible.y + cible.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator("main [role=alert]").filter({ hasText: "La demande n’a pas abouti" })).toHaveCount(3);
});

test("changement de priorité", async ({ page }) => {
  await ouvrirProjet(page);
  await couper(page);
  await page.getByLabel("Priorité").selectOption({ label: "Urgente" });
  await expect(message(page)).toBeVisible();
});

test("vérification d’une sauvegarde", async ({ page }) => {
  await page.goto("/parametres/sauvegarde");
  await page.getByLabel("Fichier de sauvegarde").setInputFiles({ name: "s.json.gz", mimeType: "application/gzip", buffer: Buffer.from("x") });
  await couper(page);
  await page.getByRole("button", { name: "Vérifier le fichier" }).click();
  await expect(message(page)).toBeVisible();
});
