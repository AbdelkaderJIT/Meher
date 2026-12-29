import type { Jour } from "@/lib/dates";
import type { Calendrier } from "@/lib/planning/calendrier";
import type { StatutOperation } from "@/lib/planning/types";

export interface LigneGantt {
  id: number;
  statut: StatutOperation;
  debutReel: Jour | null;
  finReelle: Jour | null;
  /** Days with tracked hours. */
  joursSaisis: Jour[];
  /** Days with planned work. */
  troncons: Jour[];
  marge: number | null;
}

export type Case = "FAIT" | "CRITIQUE" | "MARGE" | "INCONNUE" | null;

/** About two years: beyond, the screen freezes and Excel runs out of columns. */
export const COLONNES_MAX = 520;

/** One column per working day, from the first day with work to the last. */
export function grille(operations: LigneGantt[], calendrier: Calendrier): { jours: Jour[]; lignes: { id: number; cases: Case[] }[]; tronque: boolean } {
  const lignes = operations.map((o) => {
    const cases = new Map<Jour, Case>();
    if (o.statut === "TERMINEE") {
      if (o.debutReel && o.finReelle) for (let j = o.debutReel; j <= o.finReelle; j = calendrier.suivant(j)) cases.set(j, "FAIT");
    } else {
      const prevu = o.marge === null ? "INCONNUE" : o.marge === 0 ? "CRITIQUE" : "MARGE";
      for (const j of o.troncons) cases.set(j, prevu);
    }
    for (const j of o.joursSaisis) cases.set(j, "FAIT");
    return { id: o.id, cases };
  });

  const dates = lignes.flatMap((l) => [...l.cases.keys()]).sort();
  const jours: Jour[] = [];
  let tronque = false;
  if (dates.length) {
    let j = dates[0]!;
    for (; j <= dates.at(-1)! && jours.length < COLONNES_MAX; j = calendrier.suivant(j)) jours.push(j);
    tronque = j <= dates.at(-1)!;
    // Work recorded on a closed day still gets its column.
    for (const d of dates) if (d < j && !jours.includes(d)) jours.push(d);
    jours.sort();
  }
  return { jours, lignes: lignes.map((l) => ({ id: l.id, cases: jours.map((j) => l.cases.get(j) ?? null) })), tronque };
}

export interface Groupe<T> {
  /** Unique, also when a part comes back later in the list. */
  cle: string;
  nom: string;
  membres: T[];
}

/** By part, in the order of the list. "consecutifs": a part that comes back starts a new group. */
export function regrouper<T>(liste: T[], nomDe: (element: T) => string, { consecutifs = false } = {}): Groupe<T>[] {
  const groupes: Groupe<T>[] = [];
  for (const element of liste) {
    const nom = nomDe(element);
    const groupe = consecutifs ? (groupes.at(-1)?.nom === nom ? groupes.at(-1) : undefined) : groupes.find((g) => g.nom === nom);
    if (groupe) groupe.membres.push(element);
    else {
      const fois = groupes.filter((g) => g.nom === nom).length;
      groupes.push({ cle: `${nom} ${fois}`, nom, membres: [element] });
    }
  }
  return groupes;
}

// What needs attention wins over what is already done.
const IMPORTANCE = ["CRITIQUE", "INCONNUE", "MARGE", "FAIT"] as const;

export function resumerCases(rangees: Case[][], colonnes: number): Case[] {
  return Array.from({ length: colonnes }, (_, i) => IMPORTANCE.find((sorte) => rangees.some((r) => r[i] === sorte)) ?? null);
}
