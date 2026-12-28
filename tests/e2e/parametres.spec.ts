import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { COMPTE_TEST } from "../../playwright.config";

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(COMPTE_TEST.email);
  await page.getByLabel("Mot de passe").fill(COMPTE_TEST.motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tableau de bord" })).toBeVisible();
});

const rubrique = async (page: Page, nom: string) => {
  await page.goto("/parametres");
  await page.getByRole("navigation", { name: "Rubriques des paramètres" }).getByRole("link", { name: nom }).click();
  await expect(page.getByRole("heading", { level: 2, name: nom })).toBeVisible();
};
const formulaire = (page: Page, nom: string) => page.getByRole("form", { name: nom });
const element = (page: Page, texte: string) => page.getByRole("listitem").filter({ hasText: texte });
const alerte = (page: Page) => page.locator("main [role=alert]");

test("réglages généraux : la virgule est acceptée, une erreur ne vide rien", async ({ page }) => {
  await rubrique(page, "Général");
  const f = formulaire(page, "Réglages généraux");
  await f.getByLabel("Nom de l’entreprise").fill("Chaudières du Sud");
  await f.getByLabel("Heures de travail par jour").fill("30");
  await f.getByLabel("Samedi").check();
  await f.getByRole("button", { name: "Enregistrer" }).click();
  await expect(alerte(page)).toHaveText("Les heures par jour doivent être comprises entre 0,25 et 24.");
  await expect(f.getByLabel("Nom de l’entreprise")).toHaveValue("Chaudières du Sud");
  await expect(f.getByLabel("Samedi")).toBeChecked();

  await f.getByLabel("Heures de travail par jour").fill("7,5");
  await f.getByLabel("Absences imprévues (%)").fill("3,5");
  await f.getByRole("button", { name: "Enregistrer" }).click();
  await expect(f.getByRole("status")).toHaveText("Enregistré.");
  await page.reload();
  await expect(f.getByLabel("Heures de travail par jour")).toHaveValue("7,5");
  await expect(f.getByLabel("Absences imprévues (%)")).toHaveValue("3,5");
});

test("ouvrier : ajouter, doublon, modifier, désactiver, absence, supprimer", async ({ page }) => {
  await rubrique(page, "Ouvriers");
  const ajout = formulaire(page, "Ajouter un ouvrier");
  const ajouter = async () => {
    await ajout.getByLabel("Nom").fill("Amine");
    await ajout.getByLabel("Métier principal").selectOption({ label: "Soudeur" });
    await ajout.getByRole("button", { name: "Ajouter" }).click();
  };
  await ajouter();
  await expect(element(page, "Amine")).toContainText("Soudeur");
  await expect(ajout.getByLabel("Nom")).toHaveValue("");
  await ajouter();
  await expect(alerte(page)).toHaveText("Ce nom est déjà utilisé.");
  await expect(ajout.getByLabel("Nom")).toHaveValue("Amine");

  const amine = element(page, "Amine");
  await amine.getByText("Modifier").click();
  await amine.getByLabel("Chaudronnier", { exact: true }).check();
  await amine.getByRole("button", { name: "Enregistrer" }).click();
  await expect(amine).toContainText("aussi : Chaudronnier");
  await amine.getByRole("button", { name: "Désactiver" }).click();
  await expect(amine).toContainText("Désactivé");
  await amine.getByRole("button", { name: "Réactiver" }).click();
  await expect(amine).not.toContainText("Désactivé");

  await rubrique(page, "Congés et absences");
  const absence = formulaire(page, "Ajouter une absence");
  await absence.getByLabel("Ouvrier ou machine").selectOption({ label: "Amine" });
  await absence.getByLabel("Du").fill("2027-01-13");
  await absence.getByLabel("Au").fill("2027-01-12");
  await absence.getByLabel("Motif").fill("Congé");
  await absence.getByRole("button", { name: "Ajouter" }).click();
  await expect(alerte(page)).toHaveText("La date de fin doit être après la date de début.");
  await absence.getByLabel("Au").fill("2027-01-14");
  await absence.getByRole("button", { name: "Ajouter" }).click();
  await expect(element(page, "Amine")).toContainText("du 13/01/2027 au 14/01/2027");

  await rubrique(page, "Ouvriers");
  await element(page, "Amine").getByRole("button", { name: "Supprimer" }).click();
  await expect(element(page, "Amine")).toHaveCount(0);
});

test("jours fermés, machines, métiers et causes", async ({ page }) => {
  await rubrique(page, "Jours fermés");
  const jour = formulaire(page, "Ajouter un jour fermé");
  await jour.getByLabel("Date").fill("2027-01-20");
  await jour.getByLabel("Motif").fill("Fête");
  await jour.getByRole("button", { name: "Ajouter" }).click();
  await expect(element(page, "20/01/2027")).toContainText("Fête");
  await element(page, "20/01/2027").getByRole("button", { name: "Supprimer" }).click();
  await expect(element(page, "20/01/2027")).toHaveCount(0);

  for (const [titre, formulaireAjout, nom] of [
    ["Machines", "Ajouter une machine", "Plieuse"],
    ["Métiers", "Ajouter un métier", "Meuleur"],
    ["Causes de temps perdu", "Ajouter une cause", "Coupure de courant"],
  ] as const) {
    await rubrique(page, titre);
    const f = formulaire(page, formulaireAjout);
    await f.getByLabel("Nom").fill(nom);
    await f.getByRole("button", { name: "Ajouter" }).click();
    await expect(element(page, nom)).toBeVisible();
    await element(page, nom).getByRole("button", { name: "Supprimer" }).click();
    await expect(element(page, nom)).toHaveCount(0);
  }
});

test("modèle : créer, ajouter des opérations, refuser une boucle, déplacer", async ({ page }) => {
  await rubrique(page, "Modèles");
  const nouveau = formulaire(page, "Nouveau modèle");
  await nouveau.getByLabel("Nom").fill("Vapeur 1 t/h");
  await nouveau.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Vapeur 1 t/h" })).toBeVisible();

  const ajout = formulaire(page, "Ajouter une opération");
  const ajouter = async (nom: string, heures: string, apres: string) => {
    await ajout.getByLabel("Ensemble").fill("Corps");
    await ajout.getByLabel("Pièce").fill("Tôles");
    await ajout.getByLabel("Opération").fill(nom);
    await ajout.getByLabel("Métier").selectOption({ label: "Soudeur" });
    await ajout.getByLabel("Heures prévues").fill(heures);
    await ajout.getByLabel("Après").fill(apres);
    await ajout.getByRole("button", { name: "Ajouter" }).click();
  };
  const ligne = (n: number) => page.getByRole("row").filter({ has: page.getByRole("cell", { name: String(n), exact: true }).first() });
  const ordre = () => page.locator("tbody tr[data-numero]").evaluateAll((l) => l.map((x) => x.getAttribute("data-numero")));

  await ajouter("Découper", "4", "");
  await expect(ajout.getByLabel("N°")).toHaveValue("20");
  await expect(ajout.getByLabel("Ensemble")).toHaveValue("Corps");
  await ajouter("Rouler", "7,5", "99");
  await expect(alerte(page)).toHaveText("« Après » : l’opération 99 n’existe pas dans ce modèle.");
  await expect(ajout.getByLabel("Opération")).toHaveValue("Rouler");
  await ajouter("Rouler", "7,5", "10");
  await expect(page.getByText("2 opérations, 11,5 heures prévues")).toBeVisible();

  await page.getByRole("button", { name: "Modifier l’opération 10" }).click();
  const modif = formulaire(page, "Modifier l’opération 10");
  await modif.getByLabel("Après").fill("20");
  await modif.getByRole("button", { name: "Enregistrer" }).click();
  await expect(alerte(page)).toHaveText("Dépendance circulaire : l'opération 10 attend l'opération 20, l'opération 20 attend l'opération 10.");
  await modif.getByRole("button", { name: "Annuler" }).click();

  await page.getByRole("button", { name: "Monter l’opération 20" }).click();
  await expect.poll(ordre).toEqual(["20", "10"]);
  await page.reload();
  await expect.poll(ordre).toEqual(["20", "10"]);

  // A number inserted between two others: the form is emptied all the same.
  await ajout.getByLabel("N°").fill("15");
  await ajouter("Chanfreiner", "1", "");
  await expect.poll(ordre).toEqual(["20", "10", "15"]);
  await expect(ajout.getByLabel("Opération")).toHaveValue("");
  await expect(ajout.getByLabel("N°")).toHaveValue("30");

  await page.getByRole("button", { name: "Supprimer l’opération 10" }).click();
  await expect.poll(ordre).toEqual(["20", "15"]);
  await expect(ligne(20)).toContainText("Rouler");

  const caracteristiques = formulaire(page, "Caractéristiques");
  await caracteristiques.getByRole("button", { name: "Ajouter une ligne" }).click();
  await caracteristiques.getByLabel("Caractéristique 1").fill("Type");
  await caracteristiques.getByLabel("Valeur 1").fill("Vapeur");
  await caracteristiques.getByRole("button", { name: "Enregistrer" }).click();
  await expect(caracteristiques.getByRole("status")).toHaveText("Enregistré.");
  await page.reload();
  await expect(caracteristiques.getByLabel("Valeur 1")).toHaveValue("Vapeur");
});

test("données d’exemple : 45 opérations et 466 heures, puis suppression", async ({ page }) => {
  const env = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL };
  execSync("npm run exemple:charger", { env, stdio: "pipe" });
  await rubrique(page, "Modèles");
  await page.getByRole("link", { name: "Vapeur 2 t/h, 3 parcours" }).click();
  await expect(page.getByRole("heading", { level: 3, name: "Opérations" })).toBeVisible();
  await expect(page.getByText("45 opérations, 466 heures prévues")).toBeVisible();
  await expect(page.locator("tbody tr[data-numero]")).toHaveCount(45);
  await page.screenshot({ path: "test-results/modele-ordinateur.png", fullPage: true });
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.getByRole("heading", { level: 3, name: "Opérations" }).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 700);
  await page.screenshot({ path: "test-results/modele-tablette.png" });
  // Tablet, upright or not, and computer: every button is visible without scrolling sideways.
  for (const width of [820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const depasse = await page.locator("table").evaluate((t) => t.scrollWidth - t.parentElement!.clientWidth);
    expect(depasse, `width ${width}`).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 820, height: 1180 });
  await rubrique(page, "Ouvriers");
  await page.screenshot({ path: "test-results/ouvriers-tablette.png", fullPage: true });

  execSync("npm run exemple:supprimer", { env, stdio: "pipe" });
  await rubrique(page, "Modèles");
  await expect(page.getByRole("link", { name: "Vapeur 2 t/h, 3 parcours" })).toHaveCount(0);
});
