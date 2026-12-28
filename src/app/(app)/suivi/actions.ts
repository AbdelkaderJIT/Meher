"use server";
import { aujourdhui } from "@/lib/dates";
import { db } from "@/lib/db";
import * as journees from "@/lib/gestion/journee";
import * as S from "@/lib/gestion/schemas";
import { executer } from "@/lib/resultat";
import { exigerUtilisateur } from "@/lib/session";

export async function enregistrerJournee(date: string, donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => {
    // One value per line, in the order of the screen.
    const colonne = (nom: string) => donnees.getAll(nom);
    const [ouvriers, travaillees, perdues, causes, remarques] = ["ouvrierId", "travaillees", "perdues", "causeId", "remarque"].map(colonne);
    const lignes = colonne("operationId").map((operationId, i) => ({
      operationId,
      ouvrierId: ouvriers![i],
      heuresTravaillees: travaillees![i],
      heuresPerdues: perdues![i],
      causeId: causes![i],
      remarque: remarques![i],
    }));
    const operations = colonne("op").map((id) => ({
      operationId: id,
      terminee: donnees.get(`terminee_${String(id)}`) === "on",
      heuresRestantes: donnees.get(`reste_${String(id)}`) ?? "",
    }));
    return journees.enregistrer(db(), S.Jour.parse(date), S.Journee.parse({ lignes, operations }), aujourdhui());
  });
}
