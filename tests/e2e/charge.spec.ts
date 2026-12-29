import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { COMPTE_TEST } from "../../playwright.config";
import { baseDeTest, vider } from "../base";

// The example, "today" being Wednesday 13/01/2027: 11 and 12 are not validated.
test.describe.configure({ mode: "serial" });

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

test.beforeEach(async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(COMPTE_TEST.email);
  await page.getByLabel("Mot de passe").fill(COMPTE_TEST.motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /en cours$/ })).toBeVisible();
});

const debordement = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const tableau = (page: Page, nom: string) => page.getByRole("table", { name: nom, exact: true });
const rang = (page: Page, table: string, nom: string) => tableau(page, table).getByRole("row").filter({ has: page.getByRole("rowheader", { name: new RegExp(`^${nom}`) }) });

test("tableau de bord : projets, travail du jour, aucune alerte", async ({ page }, info) => {
  const projet = rang(page, "Projets", "P-2027-001");
  await expect(projet).toContainText("En cours");
  await expect(projet).toContainText("18/02/2027");
  await expect(projet).toContainText("26/02/2027");
  await expect(projet).toContainText("6 jours d’avance");
  await expect(page.getByRole("heading", { name: "À surveiller (0)" })).toBeVisible();
  await expect(page.getByText("2 jours passés ne sont pas validés")).toBeVisible();
  const aujourdhui = page.getByRole("region", { name: "Aujourd’hui" });
  await aujourdhui.getByText("Détail par ouvrier").click();
  await expect(aujourdhui.getByRole("listitem").first()).toContainText("P-2027-001");
  for (const width of [820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await debordement(page), `page at ${width}px`).toBeLessThanOrEqual(0);
    expect(await tableau(page, "Projets").evaluate((t) => t.scrollWidth - t.parentElement!.clientWidth), `table at ${width}px`).toBeLessThanOrEqual(0);
  }
  await page.screenshot({ path: info.outputPath("tableau-de-bord.png"), fullPage: true });
});

test("une absence prévue déclenche une alerte qui mène au projet", async ({ page }, info) => {
  const base = baseDeTest();
  const { id } = await base.ouvrier.findFirstOrThrow({ where: { nom: "Soudeur 1" } });
  await base.indisponibilite.create({ data: { ouvrierId: id, debut: new Date("2027-01-14"), fin: new Date("2027-01-15"), motif: "Congé" } });
  await base.$disconnect();
  await page.reload();
  const alerte = page.getByRole("link", { name: /P-2027-001 : Soudeur 1 est indisponible sur des dates prévues/ });
  await expect(alerte).toBeVisible();
  await page.screenshot({ path: info.outputPath("alertes.png") });
  await alerte.click();
  await expect(page).toHaveURL(/\/projets\/\d+\/operations/);
});

test("charge par semaine, pour tous les projets ou un seul", async ({ page }, info) => {
  await page.goto("/charge");
  // By default, from the current week.
  await expect(tableau(page, "Tableau de charge").getByRole("columnheader", { name: "Semaine du 11/01/2027" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Semaine du 04/01/2027" })).toHaveCount(0);
  // A chosen project opens on its first week, without touching the date.
  await page.getByLabel("Projet").selectOption({ label: "P-2027-001" });
  await page.getByRole("button", { name: "Afficher" }).click();
  await expect(tableau(page, "Tableau de charge").getByRole("columnheader", { name: "Semaine du 04/01/2027" })).toBeVisible();
  await page.getByLabel("Projet").selectOption({ label: "Tous les projets" });
  await page.getByRole("button", { name: "Afficher" }).click();
  await expect(page.getByRole("columnheader", { name: "Semaine du 04/01/2027" })).toHaveCount(0);

  await page.getByLabel("À partir du").fill("2027-01-04");
  await page.getByRole("button", { name: "Afficher" }).click();
  await expect(rang(page, "Tableau de charge", "Soudeur 1").getByRole("cell").nth(2)).toHaveText("23 h58 % de 40 h");
  await expect(rang(page, "Tableau de charge", "Rouleuse")).toContainText("16 h");
  await expect(rang(page, "Tableau de charge", "Soudeur").first()).toBeVisible();

  await page.getByLabel("Projet").selectOption({ label: "P-2027-001" });
  await page.getByRole("button", { name: "Afficher" }).click();
  await expect(page).toHaveURL(/projet=\d+/);
  await expect(tableau(page, "Tableau de charge").getByRole("columnheader", { name: "Semaine du 04/01/2027" })).toBeVisible();
  for (const width of [820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await debordement(page), `page at ${width}px`).toBeLessThanOrEqual(0);
  }
  await page.screenshot({ path: info.outputPath("charge.png"), fullPage: true });
});

test("qui fait quoi : jour, semaine, mois", async ({ page }, info) => {
  await page.goto("/charge?vue=qui");
  const jours = tableau(page, "Qui fait quoi").getByRole("columnheader");
  await expect(jours).toHaveCount(6); // the worker and five days
  await expect(rang(page, "Qui fait quoi", "Soudeur 1")).toContainText("Absent : Congé");
  await page.screenshot({ path: info.outputPath("semaine.png"), fullPage: true });

  const periode = (nom: string) => page.getByRole("navigation", { name: "Période" }).getByRole("link", { name: nom, exact: true }).click();
  await periode("Jour");
  await expect(jours).toHaveCount(2);
  await expect(jours.nth(1)).toContainText("mercredi 13/01");
  await page.getByRole("link", { name: "Suivant →" }).click();
  await expect(jours.nth(1)).toContainText("jeudi 14/01");
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue("2027-01-14");

  await periode("Mois");
  await expect(jours).toHaveCount(22); // the worker and the 21 weekdays of January 2027
  await expect(rang(page, "Qui fait quoi", "Soudeur 1")).toContainText("P-2027-001");
  for (const width of [820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await debordement(page), `page at ${width}px`).toBeLessThanOrEqual(0);
  }
  await page.screenshot({ path: info.outputPath("mois.png") });
});

test("exports Excel : le projet et la charge globale, refusés sans connexion", async ({ page, playwright }) => {
  const telecharge = async () => {
    const [fichier] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Exporter en Excel" }).click()]);
    const chemin = test.info().outputPath(fichier.suggestedFilename());
    await fichier.saveAs(chemin);
    const classeur = new ExcelJS.Workbook();
    await classeur.xlsx.readFile(chemin);
    return { nom: fichier.suggestedFilename(), onglets: classeur.worksheets.map((f) => f.name), classeur };
  };
  const nombre = (texte: string) => Number(texte.split(" h")[0]!.replace(/\s/g, "").replace(",", ".")) || 0; // "—" is 0

  await page.goto("/projets");
  await page.getByRole("link", { name: "P-2027-001" }).click();
  // 1 day in the plain example, 3 with the two days of leave added above.
  await expect(page.locator("dl > div").filter({ hasText: "Retard sur le plan de départ" }).locator("dd")).toHaveText("3 jours ouvrés");
  const adresse = `${page.url()}/export`;
  const ecran = Object.fromEntries(
    await page.locator("dl > div").evaluateAll((cartes) => cartes.map((c) => [c.querySelector("dt")!.textContent!, c.querySelector("dd")!.textContent!])),
  );
  const fiche = await telecharge();
  expect([fiche.nom, fiche.onglets]).toEqual(["Projet P-2027-001 - 2027-01-13.xlsx", ["Projet", "Opérations", "Charge", "Gantt", "Jours fermés", "Modèle"]]);

  // The file, opened again, gives the numbers and dates of the screen.
  const resultats = new Map<unknown, unknown>();
  fiche.classeur.getWorksheet("Projet")!.eachRow((r) => resultats.set(r.getCell(4).value, r.getCell(5).value));
  const jour = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10).split("-").reverse().join("/") : String(v));
  expect(ecran["Fin prévue au départ"]).toBe(jour(resultats.get("Fin prévue au départ")));
  expect(ecran["Fin prévue aujourd’hui"]).toBe(`${jour(resultats.get("Fin prévue aujourd’hui"))} (provisoire)`);
  expect(`${Math.round(Number(resultats.get("Avancement")) * 100)} %`).toBe(ecran["Avancement"]);
  for (const [aLEcran, dansExcel] of [
    ["Heures prévues", "Heures prévues"],
    ["Heures réelles", "Heures réelles saisies"],
    ["Dépassement", "Dépassement (heures)"],
    ["Temps perdu", "Temps perdu (heures)"],
  ] as const) {
    expect(nombre(ecran[aLEcran]!), aLEcran).toBe(resultats.get(dansExcel));
  }

  await page.goto("/charge");
  const charge = await telecharge();
  expect([charge.nom, charge.onglets]).toEqual(["Charge - 2027-01-13.xlsx", ["Charge", "Par métier", "Qui fait quoi"]]);
  const feuille = charge.classeur.getWorksheet("Charge")!;
  const semaines = (await tableau(page, "Tableau de charge").locator("thead th").count()) - 3; // name, métier, total
  let lignes = 0;
  for (let r = 6; feuille.getCell(r, 1).value; r++, lignes++) {
    const nom = String(feuille.getCell(r, 1).value);
    const cellules = await tableau(page, "Tableau de charge")
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader", { name: nom, exact: true }) })
      .getByRole("cell")
      .allTextContents();
    expect(cellules.slice(1, 2 + semaines).map(nombre), nom).toEqual(Array.from({ length: 1 + semaines }, (_, i) => feuille.getCell(r, 3 + i).value));
  }
  expect(lignes).toBeGreaterThanOrEqual(12);

  const anonyme = await playwright.request.newContext();
  for (const url of [adresse, new URL("/charge/export", adresse).href]) {
    const reponse = await anonyme.get(url, { maxRedirects: 0 });
    expect([401, 307]).toContain(reponse.status());
    expect(reponse.headers()["content-type"] ?? "").not.toContain("spreadsheet");
  }
  await anonyme.dispose();
});
