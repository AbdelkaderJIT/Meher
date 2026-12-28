import { formatJour } from "@/lib/dates";
import type { Raison } from "./types";

const ou = (r: { memeProjet: boolean; numero: number; projet: string }) => (r.memeProjet ? `l'opération ${r.numero}` : r.projet);

/** The French sentence shown to the user. */
export function texteRaison(raison: Raison): string {
  switch (raison.type) {
    case "DEJA_EN_COURS":
      return "Déjà en cours";
    case "DEBUT_PLANIFICATION":
      return "Rien à attendre";
    case "DEBUT_PROJET":
      return `Début du projet le ${formatJour(raison.jour)}`;
    case "PROJET_LANCE":
      return `Projet lancé le ${formatJour(raison.jour)}`;
    case "OPERATION_CREEE":
      return `Opération créée le ${formatJour(raison.jour)}`;
    case "OUVRIER_AFFECTE":
      return `${raison.nom} affecté à cette opération le ${formatJour(raison.jour)}`;
    case "MACHINE_AFFECTEE":
      return `Machine affectée le ${formatJour(raison.jour)} (${raison.nom})`;
    case "ATTEND_OPERATION":
      return `Attend l'opération ${raison.numero}`;
    case "OUVRIER_OCCUPE":
      return `${raison.nom} est occupé sur ${ou(raison)}`;
    // "Rouleuse occupée" but "Four occupé": the gender of a machine name is not known.
    case "MACHINE_OCCUPEE":
      return `Machine occupée (${raison.nom})`;
    case "OUVRIER_ABSENT":
      return `Ouvrier absent (${raison.nom})`;
    case "MACHINE_INDISPONIBLE":
      return `Machine indisponible (${raison.nom})`;
    case "PROJET_EN_PAUSE":
      return "Projet en pause";
    case "OPERATION_BLOQUEE":
      return "Opération bloquée";
  }
}
