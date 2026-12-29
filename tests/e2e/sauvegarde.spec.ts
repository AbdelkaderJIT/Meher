import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { COMPTE_TEST } from "../../playwright.config";
import { baseDeTest, vider } from "../base";

test.beforeAll(async () => {
  const base = baseDeTest();
  await vider(base);
  await base.$disconnect();
  execSync("npx tsx scripts/exemple.ts charger", { env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL }, stdio: "pipe" });
});

// The other test files expect an empty workshop.
test.afterAll(async () => {
  const base = baseDeTest();
  await vider(base);
  await base.$disconnect();
});

test("sauvegarde refusée sans connexion", async ({ request }) => {
  const reponse = await request.get("/parametres/sauvegarde/fichier", { maxRedirects: 0 });
  expect([401, 307]).toContain(reponse.status());
  expect(reponse.headers()["content-type"] ?? "").not.toContain("gzip");
});

test("télécharger la sauvegarde, puis la restaurer", async ({ page }, info) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(COMPTE_TEST.email);
  await page.getByLabel("Mot de passe").fill(COMPTE_TEST.motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tableau de bord" })).toBeVisible();

  await page.goto("/parametres");
  await page.getByRole("link", { name: "Sauvegarde", exact: true }).click();
  const [telechargement] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Télécharger la sauvegarde" }).click()]);
  expect(telechargement.suggestedFilename()).toBe("Sauvegarde 2027-01-13.json.gz");
  const chemin = info.outputPath(telechargement.suggestedFilename());
  await telechargement.saveAs(chemin);

  // Something entered after the backup: the restore removes it.
  await page.goto("/parametres/machines");
  const ajout = page.getByRole("form", { name: "Ajouter une machine" });
  await ajout.getByLabel("Nom").fill("Machine ajoutée après");
  await ajout.getByRole("button", { name: "Ajouter" }).click();
  await expect(ajout.getByRole("status")).toHaveText("Enregistré.");

  await page.goto("/parametres/sauvegarde");
  const restauration = page.getByRole("form", { name: "Restaurer une sauvegarde" });
  const choisir = restauration.getByLabel("Fichier de sauvegarde");
  const verifier = restauration.getByRole("button", { name: "Vérifier le fichier" });
  const remplacer = restauration.getByRole("button", { name: "Remplacer toutes les données" });

  await choisir.setInputFiles({ name: "notes.json", mimeType: "application/json", buffer: Buffer.from("bonjour") });
  await verifier.click();
  await expect(restauration.getByRole("alert")).toHaveText("Ce fichier n’est pas une sauvegarde de cette application.");
  await expect(remplacer).toHaveCount(0);

  // Padded with random text to pass the default 1 MB limit of server actions.
  const contenu = JSON.parse(gunzipSync(readFileSync(chemin)).toString("utf8"));
  const gros = gzipSync(JSON.stringify({ ...contenu, remplissage: randomBytes(3_000_000).toString("base64") }));
  expect(gros.length).toBeGreaterThan(2_000_000);
  await choisir.setInputFiles({ name: "grosse.json.gz", mimeType: "application/gzip", buffer: gros });
  await verifier.click();
  await expect(restauration.getByRole("status")).toContainText("1 projet, 45 opérations, 12 ouvriers, 1 modèle, 5 jours validés.");
  await page.screenshot({ path: info.outputPath("sauvegarde.png"), fullPage: true });

  // Refusing the confirmation changes nothing.
  page.once("dialog", (d) => d.dismiss());
  await remplacer.click();
  await page.reload();
  await page.goto("/parametres/machines");
  await expect(page.getByText("Machine ajoutée après")).toHaveCount(1);

  await page.goto("/parametres/sauvegarde");
  await choisir.setInputFiles(chemin);
  await verifier.click();
  page.once("dialog", (d) => d.accept());
  await remplacer.click();
  await expect(restauration.getByRole("status")).toHaveText("Sauvegarde restaurée.");
  await expect(remplacer).toHaveCount(0);

  // Still logged in, with the data of the file.
  await page.goto("/parametres/machines");
  await expect(page.getByRole("heading", { level: 1, name: "Paramètres" })).toBeVisible();
  await expect(page.getByText("Machine ajoutée après")).toHaveCount(0);
  await page.goto("/projets");
  await expect(page.getByRole("link", { name: "P-2027-001" })).toBeVisible();
});
