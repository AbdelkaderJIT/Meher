"use server";
import { db } from "@/lib/db";
import { ErreurMetier } from "@/lib/gestion/erreur";
import { resumer, restaurer } from "@/lib/gestion/sauvegarde";
import { executer, type Resultat } from "@/lib/resultat";
import { exigerUtilisateur } from "@/lib/session";

async function lireFichier(donnees: FormData) {
  const fichier = donnees.get("fichier");
  if (!(fichier instanceof File) || !fichier.size) throw new ErreurMetier("Choisissez un fichier de sauvegarde.");
  return new Uint8Array(await fichier.arrayBuffer());
}

const MOMENT = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" });
const compte = (n: number, nom: string) => `${n} ${nom}${n > 1 ? "s" : ""}`;

/** First step of a restore: checks the file and says what is in it. Nothing changes. */
export async function verifierSauvegarde(donnees: FormData): Promise<Resultat> {
  await exigerUtilisateur();
  let description = "";
  const resultat = await executer(async () => {
    const r = await resumer(db(), await lireFichier(donnees));
    const contenu = [
      compte(r.projets, "projet"),
      compte(r.operations, "opération"),
      compte(r.ouvriers, "ouvrier"),
      compte(r.modeles, "modèle"),
      `${compte(r.joursValides, "jour")} validé${r.joursValides > 1 ? "s" : ""}`,
    ].join(", ");
    description = `Sauvegarde faite le ${MOMENT.format(new Date(r.creeLe))} : ${contenu}.`;
  });
  return resultat.erreur ? resultat : { ok: description };
}

export async function restaurerSauvegarde(donnees: FormData): Promise<Resultat> {
  await exigerUtilisateur();
  const resultat = await executer(async () => restaurer(db(), await lireFichier(donnees)));
  return resultat.erreur ? resultat : { ok: "Sauvegarde restaurée." };
}
