// The alerts: they warn, they never block anything. Launched projects only.
import { absent, ajouterJours, heuresDisponibles } from "@/lib/charge";
import { formatJour, type Jour } from "@/lib/dates";
import { formatNombre } from "@/lib/formats";
import { creerCalendrier } from "@/lib/planning/calendrier";
import type { DonneesPlanning, OperationPlanifiee, Planning } from "@/lib/planning/types";

export type TypeAlerte = "RETARD" | "SURCHARGE" | "INACTIF" | "INDISPONIBLE" | "METIER" | "SANS_OUVRIER" | "EQUIPE";

export interface Alerte {
  type: TypeAlerte;
  message: string;
  lien: string;
}

export interface EntreeAlertes {
  donnees: DonneesPlanning;
  planning: Planning;
  /** Main and secondary métiers of each worker. */
  metiersOuvriers: Map<number, number[]>;
  metiersOperations: Map<number, number>;
  /** Deactivated, but the planning keeps them where they are assigned. */
  inactifs: { ouvriers: Set<number>; machines: Set<number> };
}

const ORDRE: TypeAlerte[] = ["RETARD", "SURCHARGE", "INACTIF", "INDISPONIBLE", "METIER", "SANS_OUVRIER", "EQUIPE"];
const liste = (numeros: number[]) => `${numeros.length > 1 ? "opérations" : "opération"} ${numeros.join(", ")}`;
const jours = (n: number) => `${n} jour${n > 1 ? "s" : ""} ouvré${n > 1 ? "s" : ""}`;

export function alertes({ donnees, planning, metiersOuvriers, metiersOperations, inactifs }: EntreeAlertes): Alerte[] {
  const calendrier = creerCalendrier(donnees);
  const ouvriers = new Map(donnees.ouvriers.map((o) => [o.id, o]));
  const lances = donnees.projets.filter((p) => p.statut === "EN_COURS" || p.statut === "EN_PAUSE");
  const resultats = new Map(planning.projets.map((p) => [p.projetId, p]));
  const trouvees: Alerte[] = [];

  const periode = (debut: Jour, fin: Jour) => {
    const tous: Jour[] = [];
    for (let j = debut; j <= fin; j = ajouterJours(j, 1)) tous.push(j);
    return tous;
  };
  const nomDe = (id: number) => ouvriers.get(id)!.nom;
  const machines = new Map(donnees.machines.map((m) => [m.id, m.nom]));

  const { aujourdhui } = donnees;
  // Unvalidated past days are assumed to have gone as planned: nothing to warn about there.
  const depart = planning.debutPlanification > aujourdhui ? planning.debutPlanification : aujourdhui;

  /** A coming absent working day during the operation, or a start still ahead that an absence delays. */
  function gene(planifiee: OperationPlanifiee, ouvrierId: number): boolean {
    const { nom, indisponibilites } = ouvriers.get(ouvrierId)!;
    const premier = planifiee.troncons[0]?.jour;
    if (!premier) return false;
    if (premier >= aujourdhui && planifiee.raisons.some((r) => r.type === "OUVRIER_ABSENT" && r.nom === nom)) return true;
    const absences = indisponibilites.map((i) => ({ ...i, motif: "" }));
    return periode(premier > aujourdhui ? premier : aujourdhui, planifiee.troncons.at(-1)!.jour).some((j) => calendrier.estOuvre(j) && absent(absences, j));
  }

  for (const projet of lances) {
    const resultat = resultats.get(projet.id)!;
    const lien = `/projets/${projet.id}/operations`;
    const planifiees = new Map(resultat.operations.map((o) => [o.operationId, o]));
    const restantes = projet.operations.filter((o) => o.statut !== "TERMINEE");

    const promise = projet.livraisonPromise;
    if (promise && resultat.fin && calendrier.ecart(promise, resultat.fin) > 0) {
      const retard = calendrier.ecart(promise, resultat.fin);
      trouvees.push({ type: "RETARD", lien, message: `${projet.numero} : fin prévue le ${formatJour(resultat.fin)}, après la livraison promise le ${formatJour(promise)} (${jours(retard)}).` });
    } else if (promise && resultat.aConfirmer && promise < donnees.aujourdhui) {
      trouvees.push({ type: "RETARD", lien, message: `${projet.numero} : livraison promise le ${formatJour(promise)} dépassée, date de fin à confirmer.` });
    }

    const parOuvrier = (type: "INACTIF" | "INDISPONIBLE" | "METIER", concerne: (o: (typeof restantes)[number], id: number) => boolean, texte: string) => {
      const numeros = new Map<number, number[]>();
      for (const o of restantes) {
        for (const { id } of o.ouvriers) if (concerne(o, id)) numeros.set(id, [...(numeros.get(id) ?? []), o.numero]);
      }
      for (const [id, siens] of numeros) trouvees.push({ type, lien, message: `${projet.numero} : ${nomDe(id)} ${texte} (${liste(siens)}).` });
    };
    parOuvrier("INACTIF", (_, id) => inactifs.ouvriers.has(id), "est désactivé mais reste affecté");
    for (const machineId of inactifs.machines) {
      const numeros = restantes.filter((o) => o.machine?.id === machineId).map((o) => o.numero);
      // The gender of a machine name is unknown, hence this wording.
      if (numeros.length) trouvees.push({ type: "INACTIF", lien, message: `${projet.numero} : machine désactivée (${machines.get(machineId)}), encore prévue (${liste(numeros)}).` });
    }
    parOuvrier("INDISPONIBLE", (o, id) => gene(planifiees.get(o.id)!, id), "est indisponible sur des dates prévues");
    parOuvrier("METIER", (o, id) => o.necessiteOuvrier && !metiersOuvriers.get(id)!.includes(metiersOperations.get(o.id)!), "n’a pas le métier demandé");

    const libres = resultat.operations.filter((o) => o.nonAffectee).length;
    if (libres) {
      trouvees.push({ type: "SANS_OUVRIER", lien, message: `${projet.numero} : ${libres} opération${libres > 1 ? "s" : ""} sans ouvrier. La date de fin n’est pas fiable.` });
    }

    for (const o of restantes) {
      const p = planifiees.get(o.id)!;
      if (o.ouvriers.length < 2 || !p.pretDepuis || !p.debut || p.debut < aujourdhui) continue;
      if (!p.raisons.some((r) => r.type === "OUVRIER_OCCUPE" || r.type === "OUVRIER_ABSENT")) continue;
      const attente = calendrier.ecart(p.pretDepuis, p.debut);
      if (attente > 2) {
        trouvees.push({
          type: "EQUIPE",
          lien,
          message: `${projet.numero}, opération ${o.numero} : ses ${o.ouvriers.length} ouvriers ne sont pas libres en même temps, elle attend ${jours(attente)}.`,
        });
      }
    }
  }

  // Overload: what each worker still has to do for the projects due by a date,
  // against the hours available from today to that date.
  const dus = lances.filter((p) => p.livraisonPromise !== null && p.livraisonPromise >= depart);
  /** Work planned before today on days not validated yet: assumed done. */
  const passe = (operationId: number) =>
    planning.projets
      .flatMap((p) => p.operations)
      .find((o) => o.operationId === operationId)!
      .troncons.reduce((t, x) => (x.jour < depart ? t + x.fin - x.debut : t), 0);
  const dates = [...new Set(dus.map((p) => p.livraisonPromise!))].sort();
  for (const ouvrier of donnees.ouvriers) {
    const absences = ouvrier.indisponibilites.map((i) => ({ ...i, motif: "" }));
    for (const date of dates) {
      let travail = 0;
      const projets: string[] = [];
      for (const projet of lances) {
        if (!projet.livraisonPromise || projet.livraisonPromise > date) continue;
        const siennes = projet.operations.filter((o) => o.statut !== "TERMINEE" && o.ouvriers.some((w) => w.id === ouvrier.id));
        const heures = siennes.reduce((t, o) => t + Math.max(0, o.heuresRestantes / o.ouvriers.length / (1 - donnees.tauxAbsence) - passe(o.id)), 0);
        if (heures > 0) projets.push(projet.numero);
        travail += heures;
      }
      const disponibles = heuresDisponibles(calendrier, absences, periode(depart, date), donnees.heuresParJour);
      if (travail > disponibles + 0.005) {
        trouvees.push({
          type: "SURCHARGE",
          lien: "/charge",
          message: `${ouvrier.nom} est surchargé : ${formatNombre(travail)} h à faire avant le ${formatJour(date)} (${projets.join(", ")}), ${formatNombre(disponibles)} h disponibles.`,
        });
        break;
      }
    }
  }

  return trouvees.sort((a, b) => ORDRE.indexOf(a.type) - ORDRE.indexOf(b.type));
}
