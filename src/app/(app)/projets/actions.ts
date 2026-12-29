"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { aujourdhui } from "@/lib/dates";
import { db } from "@/lib/db";
import * as projets from "@/lib/gestion/projets";
import * as S from "@/lib/gestion/schemas";
import { champs, executer } from "@/lib/resultat";
import { exigerUtilisateur } from "@/lib/session";

export async function creerProjet(donnees: FormData) {
  await exigerUtilisateur();
  let id = 0;
  const resultat = await executer(async () => (id = await projets.creer(db(), S.NouveauProjet.parse(champs(donnees)), aujourdhui())));
  if (resultat.ok) redirect(`/projets/${id}`);
  return resultat;
}

export async function enregistrerFiche(id: number, donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => projets.enregistrerFiche(db(), S.Id.parse(id), S.Projet.omit({ priorite: true }).parse(champs(donnees))));
}

export async function enregistrerCaracteristiques(id: number, donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => {
    const valeurs = donnees.getAll("valeur");
    const lignes = donnees.getAll("nom").map((nom, i) => ({ nom, valeur: valeurs[i] }));
    return projets.enregistrerCaracteristiques(db(), S.Id.parse(id), S.Caracteristiques.parse(lignes));
  });
}

export async function apercuChangement(id: number, changement: projets.Changement) {
  await exigerUtilisateur();
  return projets.apercu(db(), S.Id.parse(id), S.Changement.parse(changement), aujourdhui());
}

export async function appliquerChangement(id: number, changement: projets.Changement) {
  await exigerUtilisateur();
  return executer(() => {
    const projetId = S.Id.parse(id);
    const c = S.Changement.parse(changement);
    if (c.type === "lancer") return projets.lancer(db(), projetId, aujourdhui());
    if (c.type === "priorite") return projets.changerPriorite(db(), projetId, c.priorite);
    return projets.mettreEnPause(db(), projetId, c.pause);
  });
}

export async function livrerProjet(id: number) {
  await exigerUtilisateur();
  return executer(() => projets.livrer(db(), S.Id.parse(id), aujourdhui()));
}

export async function archiverProjet(id: number, archive: boolean) {
  await exigerUtilisateur();
  return executer(() => projets.archiver(db(), S.Id.parse(id), archive === true));
}

export async function supprimerProjet(id: number) {
  await exigerUtilisateur();
  const resultat = await executer(() => projets.supprimer(db(), S.Id.parse(id)));
  if (resultat.ok) redirect("/projets");
  return resultat;
}

export async function enregistrerOperation(projetId: number, operationId: number | null, donnees: FormData) {
  await exigerUtilisateur();
  return executer(() =>
    projets.enregistrerOperation(db(), S.Id.parse(projetId), S.Id.nullable().parse(operationId), S.OperationProjet.parse(champs(donnees, ["ouvriers"])), aujourdhui()),
  );
}

export async function affecterOuvriers(operationId: number, ouvriers: number[]) {
  await exigerUtilisateur();
  return executer(() => projets.affecterOuvriers(db(), S.Id.parse(operationId), S.Ouvriers.parse(ouvriers), aujourdhui()));
}

export async function affecterMachine(operationId: number, machineId: number | null) {
  await exigerUtilisateur();
  return executer(() => projets.affecterMachine(db(), S.Id.parse(operationId), S.Id.nullable().parse(machineId), aujourdhui()));
}

export async function deplacerOperation(id: number, sens: "haut" | "bas") {
  await exigerUtilisateur();
  return executer(() => projets.deplacerOperation(db(), S.Id.parse(id), z.enum(["haut", "bas"]).parse(sens)));
}

export async function placerOperation(id: number, cible: number) {
  await exigerUtilisateur();
  return executer(() => projets.placerOperation(db(), S.Id.parse(id), S.Id.parse(cible)));
}

export async function supprimerOperation(id: number) {
  await exigerUtilisateur();
  return executer(() => projets.supprimerOperation(db(), S.Id.parse(id)));
}

export async function bloquerOperation(id: number, bloquee: boolean) {
  await exigerUtilisateur();
  return executer(() => projets.bloquer(db(), S.Id.parse(id), bloquee === true));
}
