// Loads or removes the example data. Usage: npm run exemple:charger | exemple:supprimer
import { existsSync } from "node:fs";
import { db } from "../src/lib/db";
import { charger, supprimer } from "../src/lib/gestion/exemple";

async function principal() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  if (process.argv[2] === "charger") {
    await charger(db());
    console.log("Exemple chargé.");
  } else if (process.argv[2] === "supprimer") {
    await supprimer(db());
    console.log("Exemple supprimé.");
  } else {
    throw new Error("Usage: npm run exemple:charger | exemple:supprimer");
  }
}

principal()
  .catch((erreur) => {
    console.error(erreur instanceof Error ? erreur.message : erreur);
    process.exitCode = 1;
  })
  .finally(() => (process.env.DATABASE_URL ? db().$disconnect() : undefined));
