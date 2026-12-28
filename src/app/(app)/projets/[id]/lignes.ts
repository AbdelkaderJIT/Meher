import "server-only";
import { formatJour } from "@/lib/dates";
import { formatNombre } from "@/lib/formats";
import { calculsOperations } from "@/lib/gestion/lignes";
import type { VueProjet } from "@/lib/gestion/vue";
import { texteRaison } from "@/lib/planning/raisons";

/** Each operation with its calculated dates and reasons, as shown on the Opérations and Gantt tabs. */
export function lignesOperations(vue: VueProjet) {
  return calculsOperations(vue).map(({ operation, planifiee: p, reelles, perdues, joursSaisis, troncons }) => {
    // The saved lines are not sent to the browser.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { saisies, ...o } = operation;
    const termine = o.statut === "TERMINEE";
    const marge = !p || p.marge === null ? "—" : p.marge === 0 ? "0 h (critique)" : `${formatNombre(Math.round(p.marge * 100) / 100)} h`;
    return {
      ...o,
      reelles: formatNombre(reelles),
      perdues: formatNombre(perdues),
      debut: p?.debut ? formatJour(p.debut) : termine ? "—" : "à confirmer",
      fin: p?.fin ? formatJour(p.fin) : termine ? "—" : "à confirmer",
      marge,
      raisons: p?.raisons.map(texteRaison) ?? [],
      nonAffectee: p?.nonAffectee ?? false,
      joursSaisis,
      troncons,
      margeHeures: p?.marge ?? null,
      debutReel: p?.debut ?? null,
      finReelle: p?.fin ?? null,
    };
  });
}
