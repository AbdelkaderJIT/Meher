// Creates the single account, or updates its email and password.
// Usage: set COMPTE_EMAIL and COMPTE_MOT_DE_PASSE, then "npm run compte:creer".
import { existsSync } from "node:fs";
import { z } from "zod";
import { db } from "../src/lib/db";
import { hacher, LONGUEUR_MIN } from "../src/lib/mot-de-passe";

async function principal() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const email = z.email().safeParse(process.env.COMPTE_EMAIL?.trim().toLowerCase());
  const motDePasse = process.env.COMPTE_MOT_DE_PASSE ?? "";
  if (!email.success) throw new Error("COMPTE_EMAIL n'est pas une adresse e-mail valide.");
  if (motDePasse.length < LONGUEUR_MIN) throw new Error(`COMPTE_MOT_DE_PASSE doit contenir au moins ${LONGUEUR_MIN} caractères.`);

  const donnees = { email: email.data, motDePasseHash: await hacher(motDePasse) };
  await db().$transaction(async (tx) => {
    const existant = await tx.utilisateur.findFirst({ orderBy: { id: "asc" } });
    if (existant) {
      await tx.utilisateur.update({ where: { id: existant.id }, data: donnees });
      await tx.session.deleteMany(); // a new password closes every open session
    } else {
      await tx.utilisateur.create({ data: donnees });
    }
    await tx.echecConnexion.deleteMany();
    // The host tells which database was changed: this computer or the online one.
    const serveur = new URL(process.env.DATABASE_URL!).host;
    console.log(`${existant ? "Compte mis à jour" : "Compte créé"} dans la base ${serveur}.`);
  });
}

principal()
  .catch((erreur) => {
    console.error(erreur instanceof Error ? erreur.message : erreur);
    process.exitCode = 1;
  })
  .finally(() => (process.env.DATABASE_URL ? db().$disconnect() : undefined));
