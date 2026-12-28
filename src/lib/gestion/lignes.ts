// The numbers of each operation, as the Opérations and Gantt tabs and the Excel export show them.
import { calculerHeures } from "@/lib/planning/suivi";
import type { VueProjet } from "./vue";

export function calculsOperations({ projet, resultat }: VueProjet) {
  const planifiees = new Map(resultat?.operations.map((o) => [o.operationId, o]));
  return projet.operations.map((o) => {
    const p = planifiees.get(o.id);
    return {
      operation: o,
      planifiee: p,
      ...calculerHeures(o.saisies),
      joursSaisis: [...new Set(o.saisies.filter((s) => s.heuresTravaillees > 0).map((s) => s.date))],
      troncons: p?.troncons.map((t) => t.jour) ?? [],
    };
  });
}
