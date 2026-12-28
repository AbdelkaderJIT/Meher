// Test database only: empties everything except what the migration creates.
import { existsSync } from "node:fs";
import { db } from "../src/lib/db";

export function baseDeTest() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !new URL(url).pathname.endsWith("_test")) throw new Error("TEST_DATABASE_URL must point to a database whose name ends with _test.");
  process.env.DATABASE_URL = url;
  return db();
}

export async function vider(base: ReturnType<typeof db>) {
  await base.$executeRawUnsafe(
    `TRUNCATE "Saisie", "OperationOuvrier", "OperationDependance", "Operation", "Piece", "Ensemble", "ProjetCaracteristique", "ChangementPriorite", "Projet",
     "ModeleOperationDependance", "ModeleOperation", "ModelePiece", "ModeleEnsemble", "ModeleCaracteristique", "Modele",
     "Indisponibilite", "OuvrierMetier", "Ouvrier", "Machine", "JourFerme", "JourValide", "EchecConnexion" RESTART IDENTITY CASCADE`,
  );
  await base.metier.deleteMany({ where: { id: { gt: 9 } } });
  await base.causeTempsPerdu.deleteMany({ where: { id: { gt: 6 } } });
  await base.metier.updateMany({ data: { actif: true } });
  await base.metier.updateMany({ where: { id: { lt: 9 } }, data: { necessiteOuvrier: true } });
  await base.metier.updateMany({ where: { id: 9 }, data: { necessiteOuvrier: false } });
  await base.causeTempsPerdu.updateMany({ data: { actif: true } });
  await base.parametres.update({ where: { id: 1 }, data: { nomEntreprise: "", heuresParJour: 8, joursOuvres: [1, 2, 3, 4, 5], tauxAbsence: 0 } });
}
