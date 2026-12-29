// "Suivi du jour": what is planned or recorded on one day, and saving it.
// No "server-only": the database tests use it.
import type { PrismaClient } from "@/generated/prisma/client";
import { depuisBase, formatJour, versBase, type Jour } from "@/lib/dates";
import { proposer, type SaisieJournee } from "@/lib/journee";
import { creerCalendrier } from "@/lib/planning/calendrier";
import { heuresRestantes } from "@/lib/planning/suivi";
import { ErreurMetier } from "./erreur";
import { calculer } from "./planning";

export type { SaisieJournee };

const jour = (date: Date | null) => (date ? depuisBase(date) : null);
const lancee = (statut: string) => statut === "EN_COURS" || statut === "EN_PAUSE";
/** Delivered and archived projects are history: they are shown, never changed. */
const verrouille = (p: { statut: string; archiveLe: Date | null }) => p.statut === "LIVRE" || p.archiveLe !== null;

function veille(date: Jour): Jour {
  const d = versBase(date);
  d.setUTCDate(d.getUTCDate() - 1);
  return depuisBase(d);
}

export type EtatJournee =
  | "VALIDEE"
  | "A_VALIDER" // the next one to validate
  | "EN_ATTENTE" // an earlier day comes first
  | "FUTUR"
  | "NON_OUVRE"
  | "HORS_SUIVI"; // before the tracking starts

/** The day to open first: the next one to validate, else today or the last working day. */
export async function jourParDefaut(base: PrismaClient, aujourdhui: Jour): Promise<Jour> {
  const { donnees, planning } = await calculer(base, aujourdhui);
  const actif = donnees.projets.some((p) => lancee(p.statut));
  if (actif && planning.debutPlanification <= aujourdhui) return planning.debutPlanification;
  const calendrier = creerCalendrier(donnees);
  let j = aujourdhui;
  while (!calendrier.estOuvre(j)) j = veille(j);
  return j;
}

export async function lire(base: PrismaClient, date: Jour, aujourdhui: Jour) {
  const jourBase = versBase(date);
  const [{ donnees, planning }, validation, operations, ouvriers, causes] = await Promise.all([
    calculer(base, aujourdhui),
    base.jourValide.findUnique({ where: { date: jourBase } }),
    base.operation.findMany({
      where: {
        OR: [
          { projet: { archiveLe: null, statut: { in: ["EN_COURS", "EN_PAUSE"] } } },
          { saisies: { some: { date: jourBase } } },
          { finReelle: jourBase },
          { heuresRestantesAu: jourBase },
        ],
      },
      include: { projet: true, metier: true, ouvriers: { orderBy: [{ ordre: "asc" }, { ouvrierId: "asc" }] }, saisies: { orderBy: { id: "asc" } } },
      orderBy: [{ projetId: "asc" }, { ordre: "asc" }, { id: "asc" }],
    }),
    base.ouvrier.findMany({ include: { metier: true, indisponibilites: true }, orderBy: { nom: "asc" } }),
    base.causeTempsPerdu.findMany({ orderBy: { ordre: "asc" } }),
  ]);

  const calendrier = creerCalendrier(donnees);
  const actifs = donnees.projets.filter((p) => lancee(p.statut));
  const prochain = actifs.length && planning.debutPlanification <= aujourdhui ? planning.debutPlanification : null;
  const etat: EtatJournee = validation
    ? "VALIDEE"
    : !calendrier.estOuvre(date)
      ? "NON_OUVRE"
      : date > aujourdhui
        ? "FUTUR"
        : date === prochain
          ? "A_VALIDER"
          : prochain && date > prochain
            ? "EN_ATTENTE"
            : "HORS_SUIVI";

  const lignes: {
    operationId: number;
    ouvrierId: number | null;
    /** Planned hours; null on a validated day, whose plan is not kept. */
    prevu: number | null;
    travaillees: number;
    perdues: number;
    causeId: number | null;
    remarque: string;
  }[] = [];
  const finies = new Set<number>(); // the plan ends them on this day

  if (etat === "VALIDEE") {
    for (const o of operations) {
      const duJour = o.saisies.filter((s) => depuisBase(s.date) === date);
      for (const s of duJour) {
        lignes.push({
          operationId: o.id,
          ouvrierId: s.ouvrierId,
          prevu: null,
          travaillees: Number(s.heuresTravaillees),
          perdues: Number(s.heuresPerdues),
          causeId: s.causeId,
          remarque: s.remarque,
        });
      }
      // Finished or re-estimated that day without hours: still shown, so that it can be corrected.
      if (!duJour.length && (jour(o.finReelle) === date || jour(o.heuresRestantesAu) === date)) {
        lignes.push({ operationId: o.id, ouvrierId: o.ouvriers[0]?.ouvrierId ?? null, prevu: null, travaillees: 0, perdues: 0, causeId: null, remarque: "" });
      }
    }
  } else if (etat === "A_VALIDER" || etat === "EN_ATTENTE" || etat === "FUTUR") {
    // Launched projects only: the others have estimations, not work.
    for (const projet of actifs) {
      const planifie = planning.projets.find((p) => p.projetId === projet.id)!;
      for (const o of planifie.operations) {
        const troncon = o.troncons.find((t) => t.jour === date);
        const sansTravail = !o.troncons.length && o.heureDebut !== null && o.fin === date;
        if (!troncon && !sansTravail) continue;
        const source = projet.operations.find((x) => x.id === o.operationId)!;
        const finit = sansTravail || o.troncons.at(-1)!.jour === date;
        const proposees = proposer({
          operationId: o.operationId,
          ouvriers: source.ouvriers.map((w) => w.id),
          nonAffectee: o.nonAffectee,
          reste: source.heuresRestantes,
          duree: troncon ? troncon.fin - troncon.debut : 0,
          finit,
        });
        // With an absence rate the plan is longer than the work: a full day can do all of it.
        const toutFait = etat === "A_VALIDER" && source.heuresRestantes > 0 && proposees.reduce((t, l) => t + l.travaillees, 0) > source.heuresRestantes - 0.005;
        if ((finit || toutFait) && !o.nonAffectee) finies.add(o.operationId);
        lignes.push(...proposees.map((l) => ({ ...l, perdues: 0, causeId: null, remarque: "" })));
      }
    }
  }

  return {
    date,
    etat,
    prochain,
    joursAValider: planning.joursAValider,
    /** The last validated day, or null. */
    dernierValide: donnees.dernierJourValide,
    debutPlanification: planning.debutPlanification,
    heuresParJour: donnees.heuresParJour,
    precedent: (() => {
      let j = veille(date);
      while (!calendrier.estOuvre(j)) j = veille(j);
      return j;
    })(),
    suivant: calendrier.suivant(date),
    lignes,
    operations: operations.map((o) => {
      const estimeeAu = jour(o.heuresRestantesAu);
      const finReelle = jour(o.finReelle);
      return {
        id: o.id,
        projet: o.projet.numero,
        numero: o.numero,
        nom: o.nom,
        /** Person-hours left, everything recorded so far deducted. */
        reste: heuresRestantes(
          { heuresPrevues: Number(o.heuresPrevues), heuresRestantes: o.heuresRestantes === null ? null : Number(o.heuresRestantes), heuresRestantesAu: estimeeAu },
          o.saisies.map((s) => ({ date: depuisBase(s.date), heuresTravaillees: Number(s.heuresTravaillees), heuresPerdues: 0, cause: null })),
        ),
        terminee: etat === "VALIDEE" ? finReelle === date : finies.has(o.id),
        /** Finished on another day. */
        termineeLe: o.statut === "TERMINEE" && finReelle !== date ? finReelle : null,
        heuresRestantes: estimeeAu === date ? Number(o.heuresRestantes) : null,
        estimationPlusRecente: estimeeAu && estimeeAu > date ? estimeeAu : null,
        nonAffectee: o.metier.necessiteOuvrier && o.ouvriers.length === 0,
        verrouillee: verrouille(o.projet),
        /** Can be picked for work that was not planned. */
        ajoutable: lancee(o.projet.statut) && o.projet.archiveLe === null && (finReelle === null || finReelle >= date),
      };
    }),
    ouvriers: ouvriers.map((w) => {
      const absence = w.indisponibilites.find((i) => depuisBase(i.debut) <= date && depuisBase(i.fin) >= date);
      return { id: w.id, nom: w.nom, metier: w.metier.nom, actif: w.actif, absence: absence ? absence.motif || "Absent" : null };
    }),
    causes: causes.map(({ id, nom, actif }) => ({ id, nom, actif })),
  };
}

export type Journee = Awaited<ReturnType<typeof lire>>;

/** "Valider la journée", or the correction of a validated day. Replaces the lines of the day. */
export async function enregistrer(base: PrismaClient, date: Jour, saisie: SaisieJournee, aujourdhui: Jour) {
  if (date > aujourdhui) throw new ErreurMetier("Ce jour n’est pas encore arrivé.");
  const jourBase = versBase(date);
  const { donnees, planning } = await calculer(base, aujourdhui);
  if (!(await base.jourValide.findUnique({ where: { date: jourBase } }))) {
    if (!creerCalendrier(donnees).estOuvre(date)) throw new ErreurMetier("Ce n’est pas un jour travaillé.");
    const attendu = planning.debutPlanification;
    if (date > attendu) throw new ErreurMetier(`Validez d’abord le ${formatJour(attendu)}.`);
    if (date < attendu) throw new ErreurMetier(`Le suivi commence le ${formatJour(attendu)}.`);
  }

  await base.$transaction(
    async (tx) => {
      // One save at a time: two tabs cannot both add the lines of a day.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(1)`;
      const validation = await tx.jourValide.findUnique({ where: { date: jourBase } });
      const anciennes = await tx.saisie.findMany({ where: { date: jourBase }, include: { operation: { include: { projet: true } } } });
      const saisies = [...saisie.lignes, ...saisie.operations];
      const ids = [...new Set([...anciennes.filter((s) => !verrouille(s.operation.projet)), ...saisies].map((s) => s.operationId))];

      const operations = new Map(
        (await tx.operation.findMany({ where: { id: { in: ids } }, include: { projet: true, metier: true } })).map((o) => [o.id, o]),
      );
      for (const { operationId } of saisies) {
        const o = operations.get(operationId);
        if (!o) throw new ErreurMetier("Une opération n’existe plus. Rechargez la page.");
        if (verrouille(o.projet)) throw new ErreurMetier(`Le projet ${o.projet.numero} est livré ou archivé : il ne se modifie plus.`);
        if (!lancee(o.projet.statut)) throw new ErreurMetier(`Le projet ${o.projet.numero} n’est pas lancé.`);
      }
      const nom = (operationId: number) => {
        const o = operations.get(operationId)!;
        return `Opération ${o.numero} (${o.projet.numero})`;
      };

      // A line without hours is kept for its remark.
      const lignes = saisie.lignes.filter((l) => l.heuresTravaillees > 0 || l.heuresPerdues > 0 || l.remarque !== "");
      const parOuvrier = new Map<number, number>();
      for (const l of lignes) {
        if (l.heuresPerdues > 0 && l.causeId === null) throw new ErreurMetier(`${nom(l.operationId)} : choisissez une cause pour les heures perdues.`);
        // Real hours are counted per worker: only heat treatment, drying and the like have none.
        if (l.heuresTravaillees > 0 && l.ouvrierId === null && operations.get(l.operationId)!.metier.necessiteOuvrier) {
          throw new ErreurMetier(`${nom(l.operationId)} : indiquez qui a travaillé.`);
        }
        const cle = l.ouvrierId ?? -l.operationId;
        const total = (parOuvrier.get(cle) ?? 0) + l.heuresTravaillees + l.heuresPerdues;
        if (total > 24) throw new ErreurMetier(`${nom(l.operationId)} : plus de 24 heures sur la journée pour une même personne.`);
        parOuvrier.set(cle, total);
      }

      // The machine of the day is the one first recorded: a correction does not move
      // the hours to the machine the operation has today.
      const machineDe = (operationId: number) => {
        const ancienne = anciennes.find((s) => s.operationId === operationId);
        return ancienne ? ancienne.machineId : operations.get(operationId)!.machineId;
      };
      await tx.saisie.deleteMany({ where: { date: jourBase, operationId: { in: ids } } });
      // A cause only goes with lost hours (the database requires it).
      await tx.saisie.createMany({
        data: lignes.map((l) => ({ ...l, causeId: l.heuresPerdues > 0 ? l.causeId : null, machineId: machineDe(l.operationId), date: jourBase })),
      });

      const toutes = await tx.saisie.findMany({ where: { operationId: { in: ids } } });
      const reglages = new Map(saisie.operations.map((o) => [o.operationId, o]));
      for (const id of ids) {
        const o = operations.get(id)!;
        const reglage = reglages.get(id);
        const siennes = toutes
          .filter((s) => s.operationId === id)
          .map((s) => ({ date: depuisBase(s.date), heuresTravaillees: Number(s.heuresTravaillees), heuresPerdues: Number(s.heuresPerdues), cause: null }));
        const travaillees = siennes.filter((s) => s.heuresTravaillees > 0).map((s) => s.date).sort();
        const premier = travaillees[0] ?? null;
        const dernier = travaillees.at(-1) ?? null;

        let finie = o.statut === "TERMINEE";
        let finReelle = jour(o.finReelle);
        if (reglage?.terminee && !finie) {
          if (dernier && dernier > date) throw new ErreurMetier(`${nom(id)} : des heures sont enregistrées après ce jour, elle ne peut pas finir ici.`);
          finie = true;
          finReelle = date;
        } else if (reglage && !reglage.terminee && finie && finReelle === date) {
          finie = false;
          finReelle = null;
        }
        if (finie && finReelle && dernier && dernier > finReelle) {
          throw new ErreurMetier(`${nom(id)} : terminée le ${formatJour(finReelle)}, des heures ne peuvent pas être ajoutées après.`);
        }

        // A remaining time typed on a later day still counts: this day does not replace it.
        let restantes = o.heuresRestantes === null ? null : Number(o.heuresRestantes);
        let estimeeAu = jour(o.heuresRestantesAu);
        if (estimeeAu === date && (finie || (reglage && reglage.heuresRestantes === null))) {
          restantes = null;
          estimeeAu = null;
        }
        if (!finie && reglage && reglage.heuresRestantes !== null && !(estimeeAu && estimeeAu > date)) {
          restantes = reglage.heuresRestantes;
          estimeeAu = date;
        }
        const reste = heuresRestantes({ heuresPrevues: Number(o.heuresPrevues), heuresRestantes: restantes, heuresRestantesAu: estimeeAu }, siennes);
        if (!finie && reste <= 0 && (premier || restantes !== null)) {
          throw new ErreurMetier(`${nom(id)} : les heures prévues sont épuisées. Cochez « Terminée » ou indiquez les heures restantes.`);
        }

        const debutReel = finie && finReelle && (!premier || premier > finReelle) ? finReelle : premier;
        await tx.operation.update({
          where: { id },
          data: {
            // A blocked operation stays blocked until it is unblocked by hand.
            statut: finie ? "TERMINEE" : o.statut === "BLOQUEE" ? "BLOQUEE" : premier ? "EN_COURS" : "A_FAIRE",
            debutReel: debutReel ? versBase(debutReel) : null,
            finReelle: finReelle ? versBase(finReelle) : null,
            heuresRestantes: restantes,
            heuresRestantesAu: estimeeAu ? versBase(estimeeAu) : null,
          },
        });
      }

      // A day validated while only trying the example goes away with it.
      const reel = lignes.some((l) => !operations.get(l.operationId)!.projet.exemple);
      const seulExemple =
        (await tx.projet.count({ where: { exemple: true } })) > 0 &&
        (await tx.projet.count({ where: { exemple: false, statut: { not: "PLANIFIE" } } })) === 0;
      await tx.jourValide.upsert({
        where: { date: jourBase },
        create: { date: jourBase, exemple: seulExemple && !reel },
        update: { exemple: validation?.exemple === true && !reel },
      });
    },
    { timeout: 60_000 },
  );
}
