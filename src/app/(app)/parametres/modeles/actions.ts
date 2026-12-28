"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import * as modeles from "@/lib/gestion/modeles";
import * as S from "@/lib/gestion/schemas";
import { champs, executer } from "@/lib/resultat";
import { exigerUtilisateur } from "@/lib/session";

export async function creerModele(donnees: FormData) {
  await exigerUtilisateur();
  let id = 0;
  const resultat = await executer(async () => (id = await modeles.creer(db(), S.Nom.parse(donnees.get("nom")))));
  if (resultat.ok) redirect(`/parametres/modeles/${id}`);
  return resultat;
}

export async function dupliquerModele(source: number) {
  await exigerUtilisateur();
  let id = 0;
  const resultat = await executer(async () => (id = await modeles.dupliquer(db(), S.Id.parse(source))));
  if (resultat.ok) redirect(`/parametres/modeles/${id}`);
  return resultat;
}

export async function renommerModele(id: number, donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => modeles.renommer(db(), S.Id.parse(id), S.Nom.parse(donnees.get("nom"))));
}

export async function activerModele(id: number, actif: boolean) {
  await exigerUtilisateur();
  return executer(() => modeles.activer(db(), S.Id.parse(id), actif === true));
}

export async function supprimerModele(id: number) {
  await exigerUtilisateur();
  return executer(() => modeles.supprimer(db(), S.Id.parse(id)));
}

export async function enregistrerCaracteristiques(id: number, donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => {
    const valeurs = donnees.getAll("valeur");
    const lignes = donnees.getAll("nom").map((nom, i) => ({ nom, valeur: valeurs[i] }));
    return modeles.enregistrerCaracteristiques(db(), S.Id.parse(id), S.Caracteristiques.parse(lignes));
  });
}

export async function enregistrerOperation(modeleId: number, operationId: number | null, donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => modeles.enregistrerOperation(db(), S.Id.parse(modeleId), S.Id.nullable().parse(operationId), S.Operation.parse(champs(donnees))));
}

export async function deplacerOperation(id: number, sens: "haut" | "bas") {
  await exigerUtilisateur();
  return executer(() => modeles.deplacerOperation(db(), S.Id.parse(id), z.enum(["haut", "bas"]).parse(sens)));
}

export async function supprimerOperation(id: number) {
  await exigerUtilisateur();
  return executer(() => modeles.supprimerOperation(db(), S.Id.parse(id)));
}

export async function placerOperation(id: number, cible: number) {
  await exigerUtilisateur();
  return executer(() => modeles.placerOperation(db(), S.Id.parse(id), S.Id.parse(cible)));
}

export async function actualiserTemps(id: number) {
  await exigerUtilisateur();
  return executer(() => modeles.actualiserTemps(db(), S.Id.parse(id)));
}
