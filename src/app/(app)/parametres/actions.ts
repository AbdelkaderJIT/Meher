"use server";
import { db } from "@/lib/db";
import * as listes from "@/lib/gestion/listes";
import * as S from "@/lib/gestion/schemas";
import { champs, executer } from "@/lib/resultat";
import { exigerUtilisateur } from "@/lib/session";

export async function enregistrerParametres(donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => listes.enregistrerParametres(db(), S.Parametres.parse(champs(donnees, ["joursOuvres"]))));
}

export async function enregistrerOuvrier(id: number | null, donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => listes.enregistrerOuvrier(db(), S.Id.nullable().parse(id), S.Ouvrier.parse(champs(donnees, ["secondaires"]))));
}

export async function activerOuvrier(id: number, actif: boolean) {
  await exigerUtilisateur();
  return executer(() => listes.activerOuvrier(db(), S.Id.parse(id), actif === true));
}

export async function supprimerOuvrier(id: number) {
  await exigerUtilisateur();
  return executer(() => listes.supprimerOuvrier(db(), S.Id.parse(id)));
}

export async function enregistrerMachine(id: number | null, donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => listes.enregistrerMachine(db(), S.Id.nullable().parse(id), S.Nom.parse(donnees.get("nom"))));
}

export async function activerMachine(id: number, actif: boolean) {
  await exigerUtilisateur();
  return executer(() => listes.activerMachine(db(), S.Id.parse(id), actif === true));
}

export async function supprimerMachine(id: number) {
  await exigerUtilisateur();
  return executer(() => listes.supprimerMachine(db(), S.Id.parse(id)));
}

export async function ajouterIndisponibilite(donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => listes.ajouterIndisponibilite(db(), S.Indisponibilite.parse(champs(donnees))));
}

export async function supprimerIndisponibilite(id: number) {
  await exigerUtilisateur();
  return executer(() => listes.supprimerIndisponibilite(db(), S.Id.parse(id)));
}

export async function ajouterJourFerme(donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => listes.ajouterJourFerme(db(), S.JourFerme.parse(champs(donnees))));
}

export async function supprimerJourFerme(date: string) {
  await exigerUtilisateur();
  return executer(() => listes.supprimerJourFerme(db(), S.JourFerme.shape.date.parse(date)));
}

export async function enregistrerMetier(id: number | null, donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => listes.enregistrerMetier(db(), S.Id.nullable().parse(id), S.Metier.parse(champs(donnees))));
}

export async function activerMetier(id: number, actif: boolean) {
  await exigerUtilisateur();
  return executer(() => listes.activerMetier(db(), S.Id.parse(id), actif === true));
}

export async function supprimerMetier(id: number) {
  await exigerUtilisateur();
  return executer(() => listes.supprimerMetier(db(), S.Id.parse(id)));
}

export async function enregistrerCause(id: number | null, donnees: FormData) {
  await exigerUtilisateur();
  return executer(() => listes.enregistrerCause(db(), S.Id.nullable().parse(id), S.Nom.parse(donnees.get("nom"))));
}

export async function activerCause(id: number, actif: boolean) {
  await exigerUtilisateur();
  return executer(() => listes.activerCause(db(), S.Id.parse(id), actif === true));
}

export async function supprimerCause(id: number) {
  await exigerUtilisateur();
  return executer(() => listes.supprimerCause(db(), S.Id.parse(id)));
}
