import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { COMPTE_TEST } from "../../playwright.config";
import { baseDeTest, vider } from "../base";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const base = baseDeTest();
  await vider(base);
  await base.$disconnect();
  execSync("npx tsx scripts/exemple.ts charger", { env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL }, stdio: "pipe" });
});

test.beforeEach(async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(COMPTE_TEST.email);
  await page.getByLabel("Mot de passe").fill(COMPTE_TEST.motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /en cours$/ })).toBeVisible();
});

/** The parts start closed, except the first one with work left. */
const toutOuvrir = async (page: Page) => {
  await expect(async () => {
    const tout = page.getByRole("button", { name: "Tout ouvrir" });
    if (await tout.isVisible()) await tout.click();
    await expect(page.getByRole("button", { name: "Tout fermer" })).toBeVisible({ timeout: 1000 });
  }).toPass();
};

async function ouvrir(page: Page, numero: string, onglet?: "Opérations" | "Gantt") {
  await page.goto("/projets");
  await page.getByRole("link", { name: numero }).click();
  await expect(page.getByRole("heading", { level: 1, name: numero })).toBeVisible();
  if (!onglet) return;
  await page.getByRole("navigation", { name: "Onglets du projet" }).getByRole("link", { name: onglet }).click();
  await expect(page.getByRole("navigation", { name: "Onglets du projet" }).getByRole("link", { name: onglet })).toHaveAttribute("aria-current", "page");
  await toutOuvrir(page);
}
const resultat = (page: Page, nom: string) => page.locator("dl > div").filter({ has: page.getByText(nom, { exact: true }) }).locator("dd");
const ligne = (page: Page, numero: number) => page.locator(`tr[data-numero="${numero}"]`);
const numeros = async (page: Page) => (await page.locator("tr[data-numero]").evaluateAll((l) => l.map((x) => x.getAttribute("data-numero")))).map(Number);
const sansDebordement = async (page: Page) => {
  for (const width of [820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `page at ${width}px`).toBeLessThanOrEqual(0);
    const table = page.locator("main .overflow-x-auto");
    if (await table.count()) expect(await table.evaluate((e) => e.scrollWidth - e.clientWidth), `table at ${width}px`).toBeLessThanOrEqual(0);
  }
};

test("fiche du projet d’exemple : les résultats du cahier des charges", async ({ page }, info) => {
  await ouvrir(page, "P-2027-001");
  await expect(resultat(page, "Fin prévue au départ")).toHaveText("17/02/2027");
  await expect(resultat(page, "Fin prévue aujourd’hui")).toContainText("18/02/2027");
  await expect(resultat(page, "Avancement")).toHaveText("32 %");
  await expect(resultat(page, "Heures prévues")).toHaveText("466 h");
  await expect(resultat(page, "Heures réelles")).toHaveText("156 h");
  await expect(resultat(page, "Dépassement")).toHaveText("2 h");
  await expect(resultat(page, "Temps perdu")).toHaveText("8 h");
  await expect(page.getByText("Maladie : 8 h")).toBeVisible();
  await page.screenshot({ path: info.outputPath("fiche.png"), fullPage: true });
  await sansDebordement(page);
});

test("supprimer un projet sans travail enregistré, avec confirmation", async ({ page }) => {
  await ouvrir(page, "P-2027-001");
  const supprimer = page.getByRole("button", { name: "Supprimer", exact: true });
  await expect(page.getByRole("button", { name: "Marquer livré" })).toBeVisible();
  await expect(supprimer).toHaveCount(0); // it has recorded hours

  await page.goto("/projets");
  await page.getByText("Nouveau projet").click();
  const f = page.getByRole("form", { name: "Nouveau projet" });
  await f.getByLabel("Numéro").fill("ESSAI-SUPPRIMER");
  await f.getByLabel("Date de début").fill("2027-01-13");
  await f.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "ESSAI-SUPPRIMER" })).toBeVisible();

  // Refusing the confirmation changes nothing (the other tests accept every dialog).
  page.removeAllListeners("dialog");
  let question = "";
  page.once("dialog", (d) => {
    question = d.message();
    void d.dismiss();
  });
  await supprimer.click();
  expect(question).toContain("Supprimer définitivement le projet ESSAI-SUPPRIMER ?");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "ESSAI-SUPPRIMER" })).toBeVisible();

  page.once("dialog", (d) => void d.accept());
  await supprimer.click();
  await expect(page.getByRole("heading", { level: 1, name: "Projets" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ESSAI-SUPPRIMER" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "P-2027-001" })).toBeVisible();
});

test("un projet archivé se consulte mais ne se modifie plus", async ({ page }) => {
  await page.goto("/projets");
  await page.getByText("Nouveau projet").click();
  const f = page.getByRole("form", { name: "Nouveau projet" });
  await f.getByLabel("Numéro").fill("ESSAI-ARCHIVE");
  await f.getByLabel("Modèle").selectOption({ label: "Vapeur 2 t/h, 3 parcours" });
  await f.getByLabel("Date de début").fill("2027-01-13");
  await f.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "ESSAI-ARCHIVE" })).toBeVisible();
  await page.getByRole("button", { name: "Archiver" }).click();
  await expect(page.getByRole("button", { name: "Désarchiver" })).toBeVisible();
  await expect(page.getByLabel("Priorité")).toBeDisabled();

  const onglets = page.getByRole("navigation", { name: "Onglets du projet" });
  await onglets.getByRole("link", { name: "Opérations" }).click();
  await toutOuvrir(page);
  await expect(page.getByText("Ce projet est archivé : ses opérations ne se modifient plus.")).toBeVisible();
  await expect(page.locator("tr[data-numero]")).toHaveCount(45);
  await expect(page.locator("main table tr[data-numero] button")).toHaveCount(45); // only the names, which show the details
  await expect(page.locator("main table select, main table input")).toHaveCount(0);
  await expect(page.getByRole("form", { name: "Ajouter une opération" })).toHaveCount(0);

  await onglets.getByRole("link", { name: "Fiche" }).click();
  await page.getByRole("button", { name: "Supprimer", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projets" })).toBeVisible();
});

test("Gantt : couleurs avec un signe, et l’explication au clic", async ({ page }, info) => {
  await ouvrir(page, "P-2027-001", "Gantt");
  const sortes = (n: number) => ligne(page, n).locator("td[data-sorte]").evaluateAll((l) => [...new Set(l.map((x) => x.getAttribute("data-sorte")))]);
  expect(await sortes(10)).toEqual(["FAIT"]);
  expect(await sortes(150)).toEqual(["MARGE"]);
  expect(await sortes(450)).toEqual(["CRITIQUE"]);
  await ligne(page, 80).getByRole("button").click();
  await expect(page.getByRole("region", { name: "Détail de l’opération" })).toContainText("Attend l'opération 60");
  await page.screenshot({ path: info.outputPath("gantt.png") });
});

test("nouveau projet depuis le modèle : affecter, voir l’effet, lancer", async ({ page }, info) => {
  await page.goto("/projets");
  await page.getByText("Nouveau projet").click();
  const f = page.getByRole("form", { name: "Nouveau projet" });
  await f.getByLabel("Numéro").fill("P-2027-002");
  await f.getByLabel("Modèle").selectOption({ label: "Vapeur 2 t/h, 3 parcours" });
  await f.getByLabel("Priorité").selectOption({ label: "Urgente" });
  await f.getByLabel("Date de début").fill("2027-01-11");
  await f.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "P-2027-002" })).toBeVisible();
  await expect(resultat(page, "Fin prévue aujourd’hui")).toContainText("(estimation)");

  await page.getByRole("navigation", { name: "Onglets du projet" }).getByRole("link", { name: "Opérations" }).click();
  await toutOuvrir(page);
  await expect(page.locator("tr[data-numero]")).toHaveCount(45);
  const soixante = ligne(page, 60);
  await expect(soixante).toContainText("Non affectée");
  await soixante.getByLabel("Ouvriers de l’opération 60").first().click();
  await soixante.getByRole("checkbox", { name: /Soudeur 1/ }).check();
  await expect(soixante).not.toContainText("Non affectée");
  await soixante.getByLabel("Machine de l’opération 60").selectOption({ label: "Four de traitement" });
  await expect(soixante.getByText("Enregistrement…")).toHaveCount(0);
  await page.reload();
  await expect(ligne(page, 60).getByLabel("Machine de l’opération 60").locator("option:checked")).toHaveText("Four de traitement");
  await expect(ligne(page, 60)).toContainText("Soudeur 1");
  await page.screenshot({ path: info.outputPath("operations.png") });
  await sansDebordement(page);

  await page.getByRole("navigation", { name: "Onglets du projet" }).getByRole("link", { name: "Fiche" }).click();
  await page.getByRole("button", { name: "Lancer" }).click();
  const effet = page.getByRole("region", { name: "Effet du changement" });
  await expect(effet.getByRole("row").filter({ hasText: "P-2027-002" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("apercu.png") });
  await effet.getByRole("button", { name: "Annuler" }).click();
  await expect(resultat(page, "Fin prévue au départ")).toHaveText("Fixée au lancement");
  await page.getByRole("button", { name: "Lancer" }).click();
  await effet.getByRole("button", { name: "Confirmer" }).click();
  await expect(resultat(page, "Fin prévue au départ")).toHaveText(/\d{2}\/\d{2}\/\d{4}/);
  await expect(page.getByRole("button", { name: "Mettre en pause" })).toBeVisible();
});

test("opérations : glisser, monter, bloquer, supprimer", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1600 }); // the dragged rows must be on screen
  await ouvrir(page, "P-2027-002", "Opérations");
  const poignee = await page.getByRole("button", { name: "Glisser l’opération 30", exact: true }).boundingBox();
  const cible = await ligne(page, 10).boundingBox();
  await page.mouse.move(poignee!.x + 4, poignee!.y + 4);
  await page.mouse.down();
  await page.mouse.move(cible!.x + 60, cible!.y + cible!.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await numeros(page)).slice(0, 3)).toEqual([30, 10, 20]);
  await page.getByRole("button", { name: "Descendre l’opération 30", exact: true }).click();
  await expect.poll(async () => (await numeros(page)).slice(0, 3)).toEqual([10, 30, 20]);

  await page.getByRole("button", { name: "Bloquer l’opération 60", exact: true }).click();
  await expect(ligne(page, 60)).toContainText("Bloquée");
  await page.getByRole("navigation", { name: "Onglets du projet" }).getByRole("link", { name: "Fiche" }).click();
  await expect(resultat(page, "Fin prévue aujourd’hui")).toHaveText("à confirmer");
  await page.getByRole("navigation", { name: "Onglets du projet" }).getByRole("link", { name: "Gantt" }).click();
  await expect(ligne(page, 60)).toContainText("Bloquée");

  await page.getByRole("navigation", { name: "Onglets du projet" }).getByRole("link", { name: "Opérations" }).click();
  // The Gantt has a "Tout ouvrir" too: wait until it is gone before opening the parts.
  await expect(page.getByRole("navigation", { name: "Onglets du projet" }).getByRole("link", { name: "Opérations" })).toHaveAttribute("aria-current", "page");
  await toutOuvrir(page);
  await page.getByRole("button", { name: "Débloquer l’opération 60", exact: true }).click();
  await expect(ligne(page, 60)).toContainText("À faire");
  const question = page.waitForEvent("dialog");
  await page.getByRole("button", { name: "Supprimer l’opération 440", exact: true }).click();
  expect((await question).message()).toContain("Elle ne sera plus attendue par : 450.");
  await expect(ligne(page, 440)).toHaveCount(0);
  await page.getByRole("button", { name: "Supprimer l’opération 450", exact: true }).click();
  await expect(ligne(page, 450)).toHaveCount(0);

  await ouvrir(page, "P-2027-001", "Opérations");
  await page.getByRole("button", { name: "Supprimer l’opération 10", exact: true }).click();
  await expect(page.locator("main [role=alert]")).toContainText("Des heures sont enregistrées");
});

test.describe("tablette tactile", () => {
  test.use({ hasTouch: true, viewport: { width: 820, height: 900 } });

  test("glisser au doigt, et la liste défile au bord de l’écran", async ({ page }) => {
    await ouvrir(page, "P-2027-002", "Opérations");
    const doigt = await page.context().newCDPSession(page);
    const toucher = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
      doigt.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const centre = async (nom: string) => {
      const poignee = page.getByRole("button", { name: nom, exact: true });
      await poignee.scrollIntoViewIfNeeded();
      const b = (await poignee.boundingBox())!;
      return [b.x + b.width / 2, b.y + b.height / 2] as const;
    };

    await page.getByRole("button", { name: "Glisser l’opération 20", exact: true }).evaluate((e) => e.scrollIntoView({ block: "center" }));
    const [x, y] = await centre("Glisser l’opération 20");
    const cible = (await ligne(page, 40).boundingBox())!;
    await toucher("touchStart", x, y);
    await toucher("touchMove", x, cible.y + 10);
    await toucher("touchEnd");
    await expect.poll(async () => (await numeros(page)).slice(0, 4)).toEqual([10, 30, 40, 20]);

    const [x2, y2] = await centre("Glisser l’opération 10");
    const avant = await page.evaluate(() => window.scrollY);
    await toucher("touchStart", x2, y2);
    for (let i = 0; i < 6; i++) await toucher("touchMove", x2, 880 + (i % 2));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(avant);
    await toucher("touchEnd");
  });
});
