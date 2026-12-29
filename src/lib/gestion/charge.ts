// Reads everything the Tableau de bord, the Charge screen and the alerts need,
// with one planning calculation. The Excel export will use it too.
// No "server-only": the database tests use it.
import type { PrismaClient } from "@/generated/prisma/client";
import { alertes } from "@/lib/alertes";
import type { Activite } from "@/lib/charge";
import { depuisBase, type Jour } from "@/lib/dates";
import { creerCalendrier } from "@/lib/planning/calendrier";
import { bilanProjet } from "@/lib/planning/suivi";
import { calculer } from "./planning";

export async function lireAtelier(base: PrismaClient, aujourdhui: Jour) {
  const [{ donnees, planning }, projets, ouvriers, machines, metiers, fermes] = await Promise.all([
    calculer(base, aujourdhui),
    // Archived projects too: the hours spent on them stay in the past weeks.
    base.projet.findMany({
      orderBy: { id: "asc" },
      include: { modele: { select: { nom: true } }, operations: { include: { metier: true, ouvriers: true, saisies: { include: { cause: true } } } } },
    }),
    base.ouvrier.findMany({ orderBy: { nom: "asc" }, include: { metier: true, metiersSecondaires: true, indisponibilites: true } }),
    base.machine.findMany({ orderBy: { nom: "asc" }, include: { indisponibilites: true } }),
    base.metier.findMany({ orderBy: { ordre: "asc" } }),
    base.jourFerme.findMany(),
  ]);
  const absences = (liste: { debut: Date; fin: Date; motif: string }[]) => liste.map((i) => ({ debut: depuisBase(i.debut), fin: depuisBase(i.fin), motif: i.motif }));
  const resultats = new Map(planning.projets.map((p) => [p.projetId, p]));
  const aPlanifier = new Map(donnees.projets.flatMap((p) => p.operations.map((o) => [o.id, o])));

  const activite: Activite = {
    heuresParJour: donnees.heuresParJour,
    joursOuvres: donnees.joursOuvres,
    joursFermes: fermes.map((f) => ({ date: depuisBase(f.date), motif: f.motif })),
    ouvriers: ouvriers.map((o) => ({ id: o.id, nom: o.nom, actif: o.actif, metierId: o.metierId, metier: o.metier.nom, absences: absences(o.indisponibilites) })),
    machines: machines.map((m) => ({ id: m.id, nom: m.nom, actif: m.actif, absences: absences(m.indisponibilites) })),
    metiers: metiers.map(({ id, nom }) => ({ id, nom })),
    projets: projets.map((p) => ({ id: p.id, numero: p.numero, statut: p.statut, archive: p.archiveLe !== null })),
    operations: projets.flatMap((p) => {
      const planifiees = new Map(resultats.get(p.id)?.operations.map((o) => [o.operationId, o]));
      return p.operations.map((o) => {
        const planifiee = planifiees.get(o.id);
        return {
          operationId: o.id,
          projetId: p.id,
          numero: o.numero,
          nom: o.nom,
          metierId: o.metierId,
          necessiteOuvrier: o.metier.necessiteOuvrier,
          terminee: o.statut === "TERMINEE",
          ouvriers: o.ouvriers.map((a) => a.ouvrierId),
          machineId: o.machineId,
          saisies: o.saisies.map((s) => ({
            jour: depuisBase(s.date),
            ouvrierId: s.ouvrierId,
            machineId: s.machineId,
            heuresTravaillees: Number(s.heuresTravaillees),
            heuresPerdues: Number(s.heuresPerdues),
          })),
          troncons: planifiee?.troncons ?? [],
          sansDate: planifiee && o.statut !== "TERMINEE" && p.statut !== "LIVRE" && planifiee.heureDebut === null ? aPlanifier.get(o.id)!.heuresRestantes : 0,
        };
      });
    }),
  };

  const calendrier = creerCalendrier(donnees);
  const lignes = projets
    .filter((p) => p.archiveLe === null)
    .map((p) => {
      const resultat = resultats.get(p.id)!;
      const promise = p.livraisonPromise && depuisBase(p.livraisonPromise);
      const bilan = bilanProjet(
        p.operations.map((o) => ({
          statut: o.statut,
          heuresPrevues: Number(o.heuresPrevues),
          saisies: o.saisies.map((s) => ({
            date: depuisBase(s.date),
            heuresTravaillees: Number(s.heuresTravaillees),
            heuresPerdues: Number(s.heuresPerdues),
            cause: s.cause?.nom ?? null,
          })),
        })),
      );
      return {
        id: p.id,
        numero: p.numero,
        client: p.client,
        modele: p.modele?.nom ?? null,
        priorite: p.priorite,
        statut: p.statut,
        debut: depuisBase(p.dateDebut),
        promise,
        resultat,
        bilan,
        /** Working days between the promised delivery and the forecast: positive = late. */
        retard: resultat.fin && promise ? calendrier.ecart(promise, resultat.fin) : null,
        nonFiable: resultat.nonFiable,
      };
    });

  return {
    donnees,
    joursAValider: planning.joursAValider,
    activite,
    projets: lignes,
    alertes: alertes({
      donnees,
      planning,
      metiersOuvriers: new Map(ouvriers.map((o) => [o.id, [o.metierId, ...o.metiersSecondaires.map((m) => m.metierId)]])),
      metiersOperations: new Map(projets.flatMap((p) => p.operations.map((o) => [o.id, o.metierId]))),
      inactifs: {
        ouvriers: new Set(ouvriers.filter((o) => !o.actif).map((o) => o.id)),
        machines: new Set(machines.filter((m) => !m.actif).map((m) => m.id)),
      },
    }),
  };
}

export type Atelier = Awaited<ReturnType<typeof lireAtelier>>;
