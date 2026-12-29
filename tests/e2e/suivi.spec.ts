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
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(COMPTE_TEST.email);
  await page.getByLabel("Mot de passe").fill(COMPTE_TEST.motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /en cours$/ })).toBeVisible();
});

const ouvrirJour = async (page: Page, jour?: string) => {
  await page.goto(jour ? `/suivi?jour=${jour}` : "/suivi");
  await expect(page.getByRole("heading", { level: 1, name: /\d{4}$/ })).toBeVisible();
  await toutDetailler(page);
};
/** Each worker is shown in one summary until the lines are opened. */
const toutDetailler = async (page: Page) => {
  await expect(async () => {
    const tout = page.getByRole("button", { name: "Tout détailler" });
    if (await tout.isVisible()) await tout.click();
    await expect(page.getByRole("button", { name: "Tout replier" })).toBeVisible({ timeout: 1000 });
  }).toPass();
};
const etat = (page: Page, texte: string) => expect(page.getByRole("heading", { level: 2 }).getByText(texte, { exact: true })).toBeVisible();
const ligne = (page: Page, ouvrier: string, numero: number) => page.locator(`tr[data-ouvrier="${ouvrier}"][data-operation="${numero}"]`);
const champ = (page: Page, nom: string) => page.getByRole("form", { name: "Journée" }).getByLabel(nom, { exact: true });
const resultatProjet = async (page: Page, nom: string) => {
  await page.goto("/projets");
  await page.getByRole("link", { name: "P-2027-001" }).click();
  return page.locator("dl > div").filter({ has: page.getByText(nom, { exact: true }) }).locator("dd");
};

test("opération non affectée : les heures perdues se déduisent de celles de l’ouvrier choisi", async ({ page }) => {
  const base = baseDeTest();
  const affectations = await base.operationOuvrier.findMany({ where: { operation: { numero: 60 } } });
  await base.operationOuvrier.deleteMany({ where: { operation: { numero: 60 } } });
  try {
    await ouvrirJour(page, "2027-01-11");
    const qui = champ(page, "Qui a travaillé, P-2027-001, opération 60");
    const travaillees = champ(page, "Heures travaillées, Sans ouvrier, P-2027-001, opération 60");
    const perdues = champ(page, "Heures perdues, Sans ouvrier, P-2027-001, opération 60");
    await qui.selectOption({ label: "Soudeur 1" });
    const prevues = Number((await travaillees.inputValue()).replace(",", "."));
    expect(prevues).toBeGreaterThan(0.5);
    const reste = String(Math.round((prevues - 0.5) * 100) / 100).replace(".", ",");
    await perdues.fill("0,5");
    await expect(travaillees).toHaveValue(reste);
    // The other order: the lost hours first, the worker afterwards.
    await qui.selectOption("");
    await expect(travaillees).toHaveValue("0");
    await qui.selectOption({ label: "Soudeur 1" });
    await expect(travaillees).toHaveValue(reste);
  } finally {
    await base.operationOuvrier.createMany({ data: affectations });
    await base.$disconnect();
  }
});

test("lignes repliées : ce qui a changé se voit, et un refus les rouvre", async ({ page }) => {
  await ouvrirJour(page, "2027-01-11");
  const bouton = (nom: string) => page.getByRole("button", { name: nom, exact: true });
  const perdues = champ(page, "Heures perdues, Chaudronnier 1, P-2027-001, opération 50");
  await champ(page, "Heures travaillées, Soudeur 1, P-2027-001, opération 60").fill("1");
  await perdues.fill("1");
  // "Comme prévu" for one worker leaves what was typed for the others.
  const reste = champ(page, "Heures restantes, P-2027-001, opération 60");
  await reste.fill("5");
  await bouton("Comme prévu, Soudeur 2").click();
  await expect(reste).toHaveValue("5");
  await toutDetailler(page);
  await bouton("Tout replier").click();
  await expect(perdues).toBeHidden();
  // Changed lines must not read as "Comme prévu".
  await expect(bouton("Comme prévu, Soudeur 1")).toHaveAttribute("aria-pressed", "false");
  await expect(bouton("Problème, Soudeur 1")).toHaveAttribute("aria-pressed", "true");
  await expect(bouton("Comme prévu, Soudeur 2")).toHaveAttribute("aria-pressed", "true");
  // Refused (no cause): the faulty line comes back into sight.
  await bouton("Valider la journée").click();
  await expect(page.locator("main [role=alert]")).toContainText("choisissez une cause");
  await expect(perdues).toBeVisible();
  await expect(perdues).toHaveValue("1");
});

test("le premier jour à valider s’ouvre, prévu comme au planning ; un clic le valide", async ({ page }, info) => {
  await ouvrirJour(page);
  await expect(page).toHaveURL(/jour=2027-01-11/);
  await etat(page, "À valider");
  await expect(page.getByRole("status").first()).toContainText("2 jours passés à valider depuis le 11/01/2027");
  await expect(champ(page, "Heures travaillées, Soudeur 1, P-2027-001, opération 60")).toHaveValue("2");
  await expect(champ(page, "Heures travaillées, Chaudronnier 1, P-2027-001, opération 50")).toHaveValue("6");
  await expect(champ(page, "Terminée, P-2027-001, opération 50")).toBeChecked();
  // A day after one not validated yet shows the plan only: no false overload.
  await ouvrirJour(page, "2027-01-12");
  await etat(page, "En attente");
  await expect(ligne(page, "Soudeur 2", 210)).toBeVisible();
  await expect(page.getByText(/pour une journée de/)).toHaveCount(0);
  await ouvrirJour(page, "2027-01-11");
  await page.screenshot({ path: info.outputPath("jour.png"), fullPage: true });
  for (const width of [820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator("main table").evaluate((t) => t.scrollWidth - t.parentElement!.clientWidth), `table at ${width}px`).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `page at ${width}px`).toBeLessThanOrEqual(0);
  }
  await page.screenshot({ path: info.outputPath("jour-ecran.png") });

  // Used up and not finished: refused, and nothing typed is lost.
  await champ(page, "Terminée, P-2027-001, opération 50").uncheck();
  await champ(page, "Remarque, Soudeur 1, P-2027-001, opération 60").fill("Essai");
  await page.getByRole("button", { name: "Valider la journée" }).click();
  await expect(page.locator("main [role=alert]")).toContainText("Opération 50 (P-2027-001) : les heures prévues sont épuisées.");
  await expect(champ(page, "Remarque, Soudeur 1, P-2027-001, opération 60")).toHaveValue("Essai");
  await champ(page, "Terminée, P-2027-001, opération 50").check();
  await page.getByRole("button", { name: "Valider la journée" }).click();
  await etat(page, "✓ Validée");
  await expect(page.getByRole("status").first()).toContainText("1 jour passé à valider depuis le 12/01/2027");
  await expect(await resultatProjet(page, "Fin prévue aujourd’hui")).toContainText("18/02/2027");
});

test("temps perdu avec sa cause, puis correction d’un jour passé", async ({ page }) => {
  await ouvrirJour(page, "2027-01-12");
  const cle = "Soudeur 1, P-2027-001, opération 60";
  await champ(page, `Heures perdues, ${cle}`).fill("8");
  // The worked hours follow by themselves.
  await expect(champ(page, `Heures travaillées, ${cle}`)).toHaveValue("0");
  await page.getByRole("button", { name: "Valider la journée" }).click();
  await expect(page.locator("main [role=alert]")).toContainText("choisissez une cause");
  await champ(page, `Cause, ${cle}`).selectOption({ label: "Maladie" });
  await page.getByRole("button", { name: "Valider la journée" }).click();
  await etat(page, "✓ Validée");
  await expect(await resultatProjet(page, "Temps perdu")).toHaveText("16 h");
  await expect(await resultatProjet(page, "Fin prévue aujourd’hui")).toContainText("19/02/2027");

  await ouvrirJour(page, "2027-01-12");
  await expect(champ(page, `Heures perdues, ${cle}`)).toHaveValue("8");
  await champ(page, `Heures perdues, ${cle}`).fill("0");
  await champ(page, `Heures travaillées, ${cle}`).fill("8");
  await page.getByRole("button", { name: "Enregistrer les corrections" }).click();
  await expect(page.getByRole("form", { name: "Journée" }).getByRole("status")).toHaveText("Enregistré.");
  await expect(await resultatProjet(page, "Temps perdu")).toHaveText("8 h");
  await expect(await resultatProjet(page, "Fin prévue aujourd’hui")).toContainText("18/02/2027");
});

test("aujourd’hui : nouveau reste, travail non prévu ; demain : lecture seule", async ({ page }) => {
  await ouvrirJour(page, "2027-01-13");
  await champ(page, "Heures restantes, P-2027-001, opération 60").fill("6");
  const nonPrevu = page.getByRole("group", { name: "Travail non prévu" });
  const [choixOuvrier, choixOperation] = [nonPrevu.getByRole("combobox").nth(0), nonPrevu.getByRole("combobox").nth(1)];
  await choixOuvrier.selectOption({ label: "Peintre 1" });
  const trois90 = choixOperation.locator("option").filter({ hasText: /^390 — / });
  await choixOperation.selectOption((await trois90.getAttribute("value"))!);
  await nonPrevu.getByRole("button", { name: "Ajouter une ligne" }).click();
  await champ(page, "Heures travaillées, Peintre 1, P-2027-001, opération 390").fill("2,5");
  await page.getByRole("button", { name: "Valider la journée" }).click();
  await etat(page, "✓ Validée");
  await expect(champ(page, "Heures restantes, P-2027-001, opération 60")).toHaveValue("6");
  await expect(ligne(page, "Peintre 1", 390)).toBeVisible();
  await expect(page.getByText(/à valider depuis/)).toHaveCount(0);

  await page.getByRole("link", { name: "Jour suivant →" }).click();
  await etat(page, "À venir");
  await toutDetailler(page);
  await expect(page.getByRole("button", { name: /Valider|Enregistrer/ })).toHaveCount(0);
  await expect(ligne(page, "Soudeur 1", 60)).toBeVisible();
});

test("modèle : temps réel moyen des projets livrés, repris à la demande", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  const base = baseDeTest();
  await base.projet.updateMany({ data: { statut: "LIVRE" } }); // delivering every operation by hand would be too long
  await base.$disconnect();
  await page.goto("/parametres/modeles");
  await page.getByRole("link", { name: "Vapeur 2 t/h, 3 parcours" }).click();
  const trente = page.locator('tr[data-numero="30"]');
  await expect(trente).toContainText("réel moyen : 9 (1 projet)");
  for (const width of [820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator("table").evaluate((t) => t.scrollWidth - t.parentElement!.clientWidth), `table at ${width}px`).toBeLessThanOrEqual(0);
  }
  await page.getByRole("button", { name: "Mettre à jour le temps de l’opération 30", exact: true }).click();
  await expect(page.getByRole("button", { name: "Mettre à jour le temps de l’opération 30", exact: true })).toHaveCount(0);
  await expect(trente.locator("td").nth(3)).toContainText(/^9/);
});
