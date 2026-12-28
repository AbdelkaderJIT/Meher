import "server-only";
import { formatJour } from "@/lib/dates";
import { formatNombre } from "@/lib/formats";
import type { VueProjet } from "@/lib/gestion/vue";
import { texteRaison } from "@/lib/planning/raisons";

/** Each operation with its calculated dates and reasons, as shown on the Opérations and Gantt tabs. */
export function lignesOperations({ projet, resultat }: VueProjet) {
  const planifiees = new Map(resultat?.operations.map((o) => [o.operationId, o]));
  return projet.operations.map(({ saisies, ...o }) => {
    const p = planifiees.get(o.id);
    const termine = o.statut === "TERMINEE";
    const marge = !p || p.marge === null ? "—" : p.marge === 0 ? "0 h (critique)" : `${formatNombre(Math.round(p.marge * 100) / 100)} h`;
    return {
      ...o,
      reelles: formatNombre(Math.round(saisies.reduce((t, s) => t + s.heuresTravaillees, 0) * 100) / 100),
      perdues: formatNombre(Math.round(saisies.reduce((t, s) => t + s.heuresPerdues, 0) * 100) / 100),
      debut: p?.debut ? formatJour(p.debut) : termine ? "—" : "à confirmer",
      fin: p?.fin ? formatJour(p.fin) : termine ? "—" : "à confirmer",
      marge,
      raisons: p?.raisons.map(texteRaison) ?? [],
      nonAffectee: p?.nonAffectee ?? false,
      joursSaisis: [...new Set(saisies.filter((s) => s.heuresTravaillees > 0).map((s) => s.date))],
      troncons: p?.troncons.map((t) => t.jour) ?? [],
      margeHeures: p?.marge ?? null,
      debutReel: p?.debut ?? null,
      finReelle: p?.fin ?? null,
    };
  });
}
