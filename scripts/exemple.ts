// Loads or removes the example data. Usage: npm run exemple:charger | exemple:supprimer | exemple:supprimer-projet
import { existsSync } from "node:fs";
import { depuisBase, formatJour } from "../src/lib/dates";
import { db } from "../src/lib/db";
import { charger, supprimer, supprimerProjet } from "../src/lib/gestion/exemple";

/** Validated days that stay keep the planning after them: say which. */
async function dernierJourValide() {
  const dernier = await db().jourValide.findFirst({ orderBy: { date: "desc" } });
  if (dernier) console.log(`Attention : le ${formatJour(depuisBase(dernier.date))} reste validé. Les projets sont planifiés à partir du jour travaillé suivant.`);
}

async function principal() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  if (process.argv[2] === "charger") {
    await charger(db());
    console.log("Exemple chargé.");
    console.log("Attention : tant que le projet d’exemple est là, tous les projets sont planifiés à partir du 11/01/2027.");
    console.log("Pour le retirer : npm run exemple:supprimer-projet");
  } else if (process.argv[2] === "supprimer") {
    await supprimer(db());
    console.log("Exemple supprimé.");
    await dernierJourValide();
  } else if (process.argv[2] === "supprimer-projet") {
    await supprimerProjet(db());
    console.log("Projet d’exemple supprimé. Le modèle, les ouvriers et les machines restent.");
    await dernierJourValide();
  } else {
    throw new Error("Usage: npm run exemple:charger | exemple:supprimer | exemple:supprimer-projet");
  }
}

principal()
  .catch((erreur) => {
    console.error(erreur instanceof Error ? erreur.message : erreur);
    process.exitCode = 1;
  })
  .finally(() => (process.env.DATABASE_URL ? db().$disconnect() : undefined));
