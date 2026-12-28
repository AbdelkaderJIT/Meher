// Reads the database into the input of the planning engine. Nothing is stored:
// the dates are calculated each time.
import type { PrismaClient } from "@/generated/prisma/client";
import { depuisBase, type Jour } from "@/lib/dates";
import { planifier } from "@/lib/planning/moteur";
import { heuresRestantes } from "@/lib/planning/suivi";
import type { DonneesPlanning } from "@/lib/planning/types";

const jour = (date: Date | null) => (date ? depuisBase(date) : null);

/**
 * `archives` also plans the archived projects, to show their dates. It is safe:
 * only projects that occupy nobody (Planifié, Livré) can be archived.
 */
export async function charger(base: PrismaClient, aujourdhui: Jour, { archives = false } = {}): Promise<DonneesPlanning> {
  const [parametres, ouvriers, machines, fermes, valide, projets] = await Promise.all([
    base.parametres.findUniqueOrThrow({ where: { id: 1 } }),
    // Inactive ones too: finished or ongoing operations still name them.
    base.ouvrier.findMany({ include: { indisponibilites: true } }),
    base.machine.findMany({ include: { indisponibilites: true } }),
    base.jourFerme.findMany(),
    base.jourValide.findFirst({ orderBy: { date: "desc" } }),
    base.projet.findMany({
      where: archives ? {} : { archiveLe: null },
      include: { operations: { include: { metier: true, ouvriers: true, dependances: true, saisies: true } } },
    }),
  ]);
  const ressource = (r: { id: number; nom: string; indisponibilites: { debut: Date; fin: Date }[] }) => ({
    id: r.id,
    nom: r.nom,
    indisponibilites: r.indisponibilites.map((i) => ({ debut: depuisBase(i.debut), fin: depuisBase(i.fin) })),
  });

  return {
    aujourdhui,
    dernierJourValide: jour(valide?.date ?? null),
    heuresParJour: Number(parametres.heuresParJour),
    joursOuvres: parametres.joursOuvres,
    joursFermes: fermes.map((f) => depuisBase(f.date)),
    tauxAbsence: Number(parametres.tauxAbsence),
    ouvriers: ouvriers.map(ressource),
    machines: machines.map(ressource),
    projets: projets.map((p) => ({
      id: p.id,
      numero: p.numero,
      priorite: p.priorite,
      statut: p.statut,
      dateDebut: depuisBase(p.dateDebut),
      livraisonPromise: jour(p.livraisonPromise),
      lanceLe: jour(p.lanceLe),
      operations: p.operations.map((o) => ({
        id: o.id,
        numero: o.numero,
        ordre: o.ordre,
        necessiteOuvrier: o.metier.necessiteOuvrier,
        statut: o.statut,
        heuresRestantes: heuresRestantes(
          {
            heuresPrevues: Number(o.heuresPrevues),
            heuresRestantes: o.heuresRestantes === null ? null : Number(o.heuresRestantes),
            heuresRestantesAu: jour(o.heuresRestantesAu),
          },
          o.saisies.map((s) => ({ date: depuisBase(s.date), heuresTravaillees: Number(s.heuresTravaillees), heuresPerdues: Number(s.heuresPerdues), cause: null })),
        ),
        debutReel: jour(o.debutReel),
        finReelle: jour(o.finReelle),
        creeeLe: depuisBase(o.creeeLe),
        machine: o.machineId === null ? null : { id: o.machineId, affecteeLe: depuisBase(o.machineAffecteeLe ?? o.creeeLe) },
        ouvriers: o.ouvriers.map((a) => ({ id: a.ouvrierId, affecteLe: depuisBase(a.affecteLe) })),
        dependances: o.dependances.map((d) => d.dependDeId),
      })),
    })),
  };
}

export async function calculer(base: PrismaClient, aujourdhui: Jour, options?: { archives?: boolean }) {
  const donnees = await charger(base, aujourdhui, options);
  return { donnees, planning: planifier(donnees) };
}
