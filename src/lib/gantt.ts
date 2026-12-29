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
