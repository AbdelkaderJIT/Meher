import { expect, test, type Page } from "@playwright/test";
import { COMPTE_TEST } from "../../playwright.config";
import { baseDeTest } from "../base";

async function connecter(page: Page, motDePasse = COMPTE_TEST.motDePasse) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(COMPTE_TEST.email);
  await page.getByLabel("Mot de passe").fill(motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

// The address, the menu label and the title of the page.
const PAGES = [
  ["/", "Accueil", /en cours$/],
  ["/projets", "Projets", "Projets"],
  ["/charge", "Charge", "Tableau de charge"],
  ["/suivi", "Suivi du jour", /\d{4}$/], // the day itself
  ["/parametres", "Paramètres", "Paramètres"],
] as const;

test("sans connexion, tout est refusé", async ({ page, request, context }) => {
  for (const [adresse] of PAGES) {
    await page.goto(adresse);
    await expect(page).toHaveURL(/\/connexion$/);
  }
  expect((await request.get("/api/quelconque")).status()).toBe(401);
  // A forged cookie passes the first barrier but not the real check.
  await context.addCookies([{ name: "session", value: "faux", url: "http://localhost:4300" }]);
  await page.goto("/projets");
  await expect(page).toHaveURL(/\/connexion$/);
});

test("connexion, menus en français, déconnexion", async ({ page, context }) => {
  await connecter(page);
  await expect(page.getByRole("heading", { level: 1, name: /en cours$/ })).toBeVisible();
  for (const [adresse, menu, titre] of PAGES) {
    await page.getByRole("navigation").getByRole("link", { name: menu }).click();
    await expect(page.getByRole("heading", { level: 1, name: titre })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(adresse);
  }
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === "session")).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  // The old cookie no longer works, even if someone kept it.
  await context.addCookies(cookies);
  await page.goto("/");
  await expect(page).toHaveURL(/\/connexion$/);
});

test("les échecs des autres ne bloquent pas un navigateur déjà connecté", async ({ page, context }) => {
  await connecter(page);
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  expect((await context.cookies()).find((c) => c.name === "appareil")).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });

  const base = baseDeTest();
  await base.echecConnexion.createMany({ data: Array.from({ length: 60 }, (_, i) => ({ email: COMPTE_TEST.email, ip: `203.0.113.${i}` })) });
  await connecter(page);
  await expect(page.getByRole("heading", { level: 1, name: /en cours$/ })).toBeVisible();
  await base.echecConnexion.deleteMany();
  await base.$disconnect();
});

test("les tentatives sont limitées", async ({ page }) => {
  // Next.js errors use role=alert too, so target the message in the form.
  const message = page.locator("form [role=alert]");
  for (let i = 0; i < 5; i++) {
    await connecter(page, `mauvais-${i}`);
    await expect(message).toHaveText("Adresse e-mail ou mot de passe incorrect.");
  }
  await connecter(page); // right password, but blocked
  await expect(message).toHaveText("Trop de tentatives. Réessayez dans 15 minutes.");
});

// The last test blocks the account: unblock it for the other files.
test.afterAll(async () => {
  const base = baseDeTest();
  await base.echecConnexion.deleteMany();
  await base.$disconnect();
});
