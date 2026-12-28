import type { Jour } from "@/lib/dates";
import type { StatutOperation } from "./types";

export interface SaisieHeures {
  date: Jour;
  heuresTravaillees: number;
  heuresPerdues: number;
  cause: string | null;
}

export interface BilanProjet {
  heuresPrevues: number;
  heuresReelles: number;
  /** Real minus planned hours, on finished operations only. */
  depassement: number;
  tempsPerdu: number;
  tempsPerduParCause: Record<string, number>;
  /** Planned hours of the finished operations / all planned hours, from 0 to 1. */
  avancement: number;
}

const arrondir = (heures: number) => Math.round(heures * 100) / 100;
const somme = (valeurs: number[]) => arrondir(valeurs.reduce((total, v) => total + v, 0));

/** Remaining person-hours. Lost hours do not reduce the work left to do. */
export function heuresRestantes(
  operation: { heuresPrevues: number; heuresRestantes: number | null; heuresRestantesAu: Jour | null },
  saisies: SaisieHeures[],
): number {
  const { heuresRestantes: saisiesRestantes, heuresRestantesAu: au } = operation;
  const base = saisiesRestantes ?? operation.heuresPrevues;
  const deduites = saisiesRestantes !== null && au !== null ? saisies.filter((s) => s.date > au) : saisies;
  return Math.max(0, arrondir(base - somme(deduites.map((s) => s.heuresTravaillees))));
}

/** Real and lost hours of one operation. */
export function calculerHeures(saisies: SaisieHeures[]) {
  return { reelles: somme(saisies.map((s) => s.heuresTravaillees)), perdues: somme(saisies.map((s) => s.heuresPerdues)) };
}

export function bilanProjet(operations: { statut: StatutOperation; heuresPrevues: number; saisies: SaisieHeures[] }[]): BilanProjet {
  const reelles = (saisies: SaisieHeures[]) => somme(saisies.map((s) => s.heuresTravaillees));
  const terminees = operations.filter((o) => o.statut === "TERMINEE");
  const toutes = operations.flatMap((o) => o.saisies);

  const tempsPerduParCause: Record<string, number> = {};
  for (const s of toutes) {
    if (s.heuresPerdues === 0) continue;
    const cause = s.cause ?? "Autre";
    tempsPerduParCause[cause] = arrondir((tempsPerduParCause[cause] ?? 0) + s.heuresPerdues);
  }

  const heuresPrevues = somme(operations.map((o) => o.heuresPrevues));
  return {
    heuresPrevues,
    heuresReelles: reelles(toutes),
    depassement: somme(terminees.map((o) => reelles(o.saisies) - o.heuresPrevues)),
    tempsPerdu: somme(toutes.map((s) => s.heuresPerdues)),
    tempsPerduParCause,
    avancement: heuresPrevues === 0 ? 0 : somme(terminees.map((o) => o.heuresPrevues)) / heuresPrevues,
  };
}
