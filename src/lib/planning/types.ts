import type { Jour } from "@/lib/dates";

// Input and output of the planning engine: plain numbers and "YYYY-MM-DD" days
// only, so that the engine knows nothing about the database or the screens.

export type Priorite = "URGENTE" | "HAUTE" | "NORMALE";
export type StatutProjet = "PLANIFIE" | "EN_COURS" | "EN_PAUSE" | "LIVRE";
export type StatutOperation = "A_FAIRE" | "EN_COURS" | "TERMINEE" | "BLOQUEE";

export interface OperationAPlanifier {
  id: number;
  numero: number; // what the user sees: 10, 20, 30...
  ordre: number;
  necessiteOuvrier: boolean; // from its métier
  statut: StatutOperation;
  heuresRestantes: number; // person-hours, see heuresRestantes() in suivi.ts
  debutReel: Jour | null;
  finReelle: Jour | null;
  creeeLe: Jour;
  machine: { id: number; affecteeLe: Jour } | null;
  ouvriers: { id: number; affecteLe: Jour }[];
  dependances: number[]; // ids of operations of the same project
}

export interface ProjetAPlanifier {
  id: number; // also the creation order
  numero: string;
  priorite: Priorite;
  statut: StatutProjet;
  dateDebut: Jour;
  livraisonPromise: Jour | null;
  lanceLe: Jour | null;
  operations: OperationAPlanifier[];
}

export interface Indisponibilite {
  debut: Jour;
  fin: Jour; // included
}

export interface Ressource {
  id: number;
  nom: string;
  indisponibilites: Indisponibilite[];
}

export interface DonneesPlanning {
  aujourdhui: Jour;
  dernierJourValide: Jour | null;
  heuresParJour: number;
  joursOuvres: number[]; // ISO: 1 = lundi ... 7 = dimanche
  joursFermes: Jour[];
  tauxAbsence: number; // 0.05 = 5 %
  ouvriers: Ressource[];
  machines: Ressource[];
  projets: ProjetAPlanifier[];
}

/** Why an operation starts when it does, or why it has no date. */
export type Raison =
  | { type: "DEJA_EN_COURS" }
  | { type: "DEBUT_PLANIFICATION" }
  | { type: "DEBUT_PROJET"; jour: Jour }
  | { type: "PROJET_LANCE"; jour: Jour }
  | { type: "OPERATION_CREEE"; jour: Jour }
  | { type: "OUVRIER_AFFECTE"; jour: Jour; nom: string }
  | { type: "MACHINE_AFFECTEE"; jour: Jour; nom: string }
  | { type: "ATTEND_OPERATION"; operationId: number; numero: number }
  | { type: "OUVRIER_OCCUPE"; nom: string; operationId: number; numero: number; projet: string; memeProjet: boolean }
  | { type: "MACHINE_OCCUPEE"; nom: string; operationId: number; numero: number; projet: string; memeProjet: boolean }
  | { type: "OUVRIER_ABSENT"; nom: string }
  | { type: "MACHINE_INDISPONIBLE"; nom: string }
  | { type: "PROJET_EN_PAUSE" }
  | { type: "OPERATION_BLOQUEE" };

/** Work on one day, in hours since the morning. Each assigned worker is busy fin - debut hours. */
export interface Troncon {
  jour: Jour;
  debut: number;
  fin: number;
}

export interface OperationPlanifiee {
  operationId: number;
  numero: number;
  /** Real dates when they exist. Null = no date can be given ("à confirmer"). */
  debut: Jour | null;
  fin: Jour | null;
  /** Remaining work, in working hours since the origin of the planning. Null when finished or without date. */
  heureDebut: number | null;
  heureFin: number | null;
  /** Hours the operation can slip without moving the end of its project. 0 = critical. */
  marge: number | null;
  troncons: Troncon[];
  /** Its métier needs a worker and none is assigned. */
  nonAffectee: boolean;
  /**
   * Not started yet: the day from which it could have started if its workers and
   * machine had been free. It is not moved forward by validated days.
   */
  pretDepuis: Jour | null;
  /** Some of this planned work is on a past day that is not validated yet. */
  aValider: boolean;
  raisons: Raison[];
}

export interface ProjetPlanifie {
  projetId: number;
  /** "Fin prévue aujourd'hui"; the real end when everything is finished; null when "à confirmer". */
  fin: Jour | null;
  heureFin: number | null;
  aConfirmer: boolean;
  /** Not launched: calculated as if it were launched today. */
  estimation: boolean;
  /** The dates may still change when the past days are validated. */
  provisoire: boolean;
  /** At least one unfinished operation is "Non affectée". */
  nonFiable: boolean;
  operations: OperationPlanifiee[];
}

export interface Planning {
  /** Hour 0 of every heureDebut and heureFin. */
  origine: Jour;
  debutPlanification: Jour;
  /** Past working days not validated yet, oldest first. */
  joursAValider: Jour[];
  projets: ProjetPlanifie[];
}
