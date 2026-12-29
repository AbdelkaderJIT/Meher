// The days shown by "Qui fait quoi": a day, a week or a month.
import { ajouterJours, lundi, type Activite } from "@/lib/charge";
import { versBase, type Jour } from "@/lib/dates";

export const PERIODES = { jour: "Jour", semaine: "Semaine", mois: "Mois" } as const;
export type Periode = keyof typeof PERIODES;

export const lirePeriode = (texte: string | null | undefined): Periode => (texte && Object.hasOwn(PERIODES, texte) ? (texte as Periode) : "semaine");

const moisSuivant = (j: Jour, sens: 1 | -1) => {
  const date = versBase(`${j.slice(0, 7)}-01`);
  date.setUTCMonth(date.getUTCMonth() + sens);
  return date.toISOString().slice(0, 10);
};

/** The days of the period, and the first day of the periods before and after. */
export function periodeDe(periode: Periode, date: Jour, activite: Pick<Activite, "joursOuvres" | "operations">) {
  // Days worked outside the usual week, if the settings changed since, stay visible.
  const travailles = new Set(activite.operations.flatMap((o) => o.saisies.filter((s) => s.heuresTravaillees > 0 || s.heuresPerdues > 0).map((s) => s.jour)));
  const ouvre = (j: Jour) => activite.joursOuvres.includes(versBase(j).getUTCDay() || 7) || travailles.has(j);
  const voisin = (sens: 1 | -1) => {
    let j = ajouterJours(date, sens);
    while (!ouvre(j)) j = ajouterJours(j, sens);
    return j;
  };
  const de = (debut: Jour, fin: Jour) => {
    const jours: Jour[] = [];
    for (let j = debut; j < fin; j = ajouterJours(j, 1)) if (ouvre(j)) jours.push(j);
    return jours;
  };
  if (periode === "jour") return { jours: [date], avant: voisin(-1), apres: voisin(1) };
  if (periode === "semaine") {
    const debut = lundi(date);
    return { jours: de(debut, ajouterJours(debut, 7)), avant: ajouterJours(debut, -7), apres: ajouterJours(debut, 7) };
  }
  return { jours: de(`${date.slice(0, 7)}-01`, moisSuivant(date, 1)), avant: moisSuivant(date, -1), apres: moisSuivant(date, 1) };
}
