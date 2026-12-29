// Projects and their operations. No "server-only": the database tests use it.
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { depuisBase, versBase, type Jour } from "@/lib/dates";
import { creerCalendrier } from "@/lib/planning/calendrier";
import { planifier } from "@/lib/planning/moteur";
import type { DonneesPlanning, Priorite } from "@/lib/planning/types";
import type { z } from "zod";
import { NOUVELLE, placer, resoudreDependances } from "./dependances";
import { ErreurMetier } from "./erreur";
import { charger } from "./planning";
import type * as S from "./schemas";

type Base = PrismaClient;
type Tx = Prisma.TransactionClient;
export type SaisieProjet = z.output<typeof S.Projet>;
export type SaisieOperationProjet = z.output<typeof S.OperationProjet>;
export type Changement = z.output<typeof S.Changement>;

const PAR_ORDRE = [{ ordre: "asc" as const }, { id: "asc" as const }];
const jour = (date: Date | null) => (date ? depuisBase(date) : null);

export async function lire(base: Base, id: number) {
  const projet = await base.projet.findUnique({
    where: { id },
    include: {
      modele: { select: { nom: true } },
      caracteristiques: { orderBy: PAR_ORDRE },
      operations: {
        orderBy: PAR_ORDRE,
        include: {
          piece: { include: { ensemble: true } },
          dependances: { include: { dependDe: true } },
          ouvriers: { orderBy: [{ ordre: "asc" }, { ouvrierId: "asc" }] },
          saisies: { include: { cause: true } },
        },
      },
    },
  });
  if (!projet) return null;
  return {
    id: projet.id,
    numero: projet.numero,
    client: projet.client,
    numeroCommande: projet.numeroCommande,
    modele: projet.modele?.nom ?? null,
    priorite: projet.priorite,
    statut: projet.statut,
    dateDebut: depuisBase(projet.dateDebut),
    livraisonPromise: jour(projet.livraisonPromise),
    lanceLe: jour(projet.lanceLe),
    finPrevueDepart: jour(projet.finPrevueDepart),
    livreLe: jour(projet.livreLe),
    archive: projet.archiveLe !== null,
    remarques: projet.remarques,
    caracteristiques: projet.caracteristiques.map(({ nom, valeur }) => ({ nom, valeur })),
    operations: projet.operations.map((o) => ({
      id: o.id,
      numero: o.numero,
      ensemble: o.piece.ensemble.nom,
      piece: o.piece.nom,
      nom: o.nom,
      metierId: o.metierId,
      heuresPrevues: Number(o.heuresPrevues),
      statut: o.statut,
      apres: o.dependances.map((d) => d.dependDe.numero).sort((a, b) => a - b),
      ouvriers: o.ouvriers.map((a) => a.ouvrierId),
      machineId: o.machineId,
      matiere: o.matiere,
      numeroPlan: o.numeroPlan,
      remarques: o.remarques,
      saisies: o.saisies.map((s) => ({
        date: depuisBase(s.date),
        heuresTravaillees: Number(s.heuresTravaillees),
        heuresPerdues: Number(s.heuresPerdues),
        cause: s.cause?.nom ?? null,
      })),
    })),
  };
}

/** "P-2027-008" after the last number of the year, archived projects included. */
export async function prochainNumero(base: Base, annee: string) {
  const prefixe = `P-${annee}-`;
  const projets = await base.projet.findMany({ where: { numero: { startsWith: prefixe } }, select: { numero: true } });
  const dernier = Math.max(0, ...projets.map((p) => Number(p.numero.slice(prefixe.length)) || 0));
  return prefixe + String(dernier + 1).padStart(3, "0");
}

async function numeroLibre(tx: Tx, numero: string, sauf?: number) {
  const autre = await tx.projet.findUnique({ where: { numero } });
  if (autre && autre.id !== sauf) throw new ErreurMetier(`Le numéro ${numero} est déjà utilisé.`);
}

const colonnes = ({ dateDebut, livraisonPromise, ...reste }: SaisieProjet) => ({
  ...reste,
  dateDebut: versBase(dateDebut),
  livraisonPromise: livraisonPromise ? versBase(livraisonPromise) : null,
});

/** From a model everything is copied: later changes on one side never touch the other. */
export async function creer(base: Base, { modeleId, ...saisie }: SaisieProjet & { modeleId: number | null }, aujourdhui: Jour) {
  return base.$transaction(
    async (tx) => {
      await numeroLibre(tx, saisie.numero);
      const projet = await tx.projet.create({ data: { ...colonnes(saisie), modeleId } });
      if (modeleId === null) return projet.id;

      const modele = await tx.modele.findUnique({
        where: { id: modeleId },
        include: {
          caracteristiques: true,
          ensembles: { include: { pieces: true } },
          operations: { include: { dependances: true } },
        },
      });
      if (!modele) throw new ErreurMetier("Ce modèle n’existe plus.");
      const creeeLe = versBase(aujourdhui);

      await tx.projetCaracteristique.createMany({
        data: modele.caracteristiques.map(({ nom, valeur, ordre }) => ({ projetId: projet.id, nom, valeur, ordre })),
      });
      const ensembles = await tx.ensemble.createManyAndReturn({
        data: modele.ensembles.map(({ nom, ordre }) => ({ projetId: projet.id, nom, ordre })),
      });
      const ensembleDe = new Map(modele.ensembles.map((e) => [e.id, ensembles.find((x) => x.nom === e.nom)!.id]));
      const modelePieces = modele.ensembles.flatMap((e) => e.pieces);
      const pieces = await tx.piece.createManyAndReturn({
        data: modelePieces.map(({ ensembleId, nom, ordre }) => ({ ensembleId: ensembleDe.get(ensembleId)!, nom, ordre })),
      });
      const pieceDe = new Map(modelePieces.map((p) => [p.id, pieces.find((x) => x.nom === p.nom && x.ensembleId === ensembleDe.get(p.ensembleId))!.id]));
      const operations = await tx.operation.createManyAndReturn({
        data: modele.operations.map((o) => ({
          projetId: projet.id,
          pieceId: pieceDe.get(o.pieceId)!,
          modeleOperationId: o.id,
          numero: o.numero,
          ordre: o.ordre,
          nom: o.nom,
          metierId: o.metierId,
          heuresPrevues: o.heuresPrevues,
          machineId: o.machineId,
          machineAffecteeLe: o.machineId === null ? null : creeeLe,
          matiere: o.matiere,
          creeeLe,
        })),
      });
      const operationDe = new Map(modele.operations.map((o) => [o.id, operations.find((x) => x.numero === o.numero)!.id]));
      await tx.operationDependance.createMany({
        data: modele.operations.flatMap((o) =>
          o.dependances.map((d) => ({ operationId: operationDe.get(o.id)!, dependDeId: operationDe.get(d.dependDeId)! })),
        ),
      });
      return projet.id;
    },
    { timeout: 60_000 },
  );
}

export async function enregistrerFiche(base: Base, id: number, saisie: Omit<SaisieProjet, "priorite">) {
  const { numero, client, numeroCommande, dateDebut, livraisonPromise, remarques } = saisie;
  await base.$transaction(async (tx) => {
    await numeroLibre(tx, numero, id);
    await tx.projet.update({
      where: { id },
      data: {
        numero,
        client,
        numeroCommande,
        remarques,
        dateDebut: versBase(dateDebut),
        livraisonPromise: livraisonPromise ? versBase(livraisonPromise) : null,
      },
    });
  });
}

export async function enregistrerCaracteristiques(base: Base, projetId: number, lignes: { nom: string; valeur: string }[]) {
  await base.$transaction([
    base.projetCaracteristique.deleteMany({ where: { projetId } }),
    base.projetCaracteristique.createMany({ data: lignes.map((l, ordre) => ({ ...l, projetId, ordre })) }),
  ]);
}

// ---------------------------------------------------------------- Operations

/** Delivered and archived projects are never changed. */
export const verrouille = (p: { statut: string; archiveLe: Date | null }) => p.statut === "LIVRE" || p.archiveLe !== null;

function refuserSiVerrouille(p: { numero: string; statut: string; archiveLe: Date | null }) {
  if (verrouille(p)) throw new ErreurMetier(`Le projet ${p.numero} est livré ou archivé : il ne se modifie plus.`);
}
const projetModifiable = async (tx: Tx, id: number) => refuserSiVerrouille(await tx.projet.findUniqueOrThrow({ where: { id } }));
const operationModifiable = async (tx: Tx, id: number) =>
  refuserSiVerrouille((await tx.operation.findUniqueOrThrow({ where: { id }, include: { projet: true } })).projet);

async function trouverPiece(tx: Tx, projetId: number, ensemble: string, piece: string) {
  const e =
    (await tx.ensemble.findUnique({ where: { projetId_nom: { projetId, nom: ensemble } } })) ??
    (await tx.ensemble.create({ data: { projetId, nom: ensemble, ordre: await tx.ensemble.count({ where: { projetId } }) } }));
  return (
    (await tx.piece.findUnique({ where: { ensembleId_nom: { ensembleId: e.id, nom: piece } } })) ??
    (await tx.piece.create({ data: { ensembleId: e.id, nom: piece, ordre: await tx.piece.count({ where: { ensembleId: e.id } }) } }))
  );
}

async function retirerGroupesVides(tx: Tx, projetId: number) {
  await tx.piece.deleteMany({ where: { ensemble: { projetId }, operations: { none: {} } } });
  await tx.ensemble.deleteMany({ where: { projetId, pieces: { none: {} } } });
}

/** Keeps the assignment day of the workers who stay: the planning never goes back before it. */
async function ecrireOuvriers(tx: Tx, operationId: number, ouvriers: number[], aujourdhui: Jour) {
  const anciens = await tx.operationOuvrier.findMany({ where: { operationId } });
  await tx.operationOuvrier.deleteMany({ where: { operationId, ouvrierId: { notIn: ouvriers } } });
  for (const [ordre, ouvrierId] of ouvriers.entries()) {
    if (anciens.some((a) => a.ouvrierId === ouvrierId)) {
      await tx.operationOuvrier.update({ where: { operationId_ouvrierId: { operationId, ouvrierId } }, data: { ordre } });
    } else {
      await tx.operationOuvrier.create({ data: { operationId, ouvrierId, ordre, affecteLe: versBase(aujourdhui) } });
    }
  }
}

const dateMachine = (avant: { machineId: number | null; machineAffecteeLe: Date | null } | null, machineId: number | null, aujourdhui: Jour) => {
  if (machineId === null) return null;
  return avant?.machineId === machineId ? avant.machineAffecteeLe : versBase(aujourdhui);
};

/** Adds (id null) or changes an operation. A new one goes after the last operation of its pièce. */
export async function enregistrerOperation(base: Base, projetId: number, id: number | null, saisie: SaisieOperationProjet, aujourdhui: Jour) {
  const { numero, ensemble, piece, apres, ouvriers, ...champs } = saisie;
  await base.$transaction(async (tx) => {
    await projetModifiable(tx, projetId);
    const operations = await tx.operation.findMany({ where: { projetId }, orderBy: PAR_ORDRE, include: { dependances: true } });
    const avant = operations.find((o) => o.id === id) ?? null;
    if (id !== null && !avant) throw new ErreurMetier("Cette opération n’existe plus.");
    const dependances = resoudreDependances(operations.filter((o) => o.id !== id), id ?? NOUVELLE, numero, apres, "projet");

    const pieceId = (await trouverPiece(tx, projetId, ensemble, piece)).id;
    const data = { ...champs, numero, pieceId, machineAffecteeLe: dateMachine(avant, champs.machineId, aujourdhui) };
    let operationId: number;
    if (id !== null) {
      operationId = id;
      await tx.operation.update({ where: { id }, data });
      await tx.operationDependance.deleteMany({ where: { operationId } });
    } else {
      const derniere = operations.findLast((o) => o.pieceId === pieceId) ?? operations.at(-1);
      const ordre = derniere ? derniere.ordre + 1 : 0;
      await tx.operation.updateMany({ where: { projetId, ordre: { gte: ordre } }, data: { ordre: { increment: 1 } } });
      operationId = (await tx.operation.create({ data: { ...data, projetId, ordre, creeeLe: versBase(aujourdhui) } })).id;
    }
    await tx.operationDependance.createMany({ data: dependances.map((dependDeId) => ({ operationId, dependDeId })) });
    await ecrireOuvriers(tx, operationId, ouvriers, aujourdhui);
    await retirerGroupesVides(tx, projetId);
  });
}

export async function affecterOuvriers(base: Base, operationId: number, ouvriers: number[], aujourdhui: Jour) {
  await base.$transaction(async (tx) => {
    await operationModifiable(tx, operationId);
    await ecrireOuvriers(tx, operationId, ouvriers, aujourdhui);
  });
}

export async function affecterMachine(base: Base, operationId: number, machineId: number | null, aujourdhui: Jour) {
  await base.$transaction(async (tx) => {
    await operationModifiable(tx, operationId);
    const avant = await tx.operation.findUniqueOrThrow({ where: { id: operationId } });
    await tx.operation.update({ where: { id: operationId }, data: { machineId, machineAffecteeLe: dateMachine(avant, machineId, aujourdhui) } });
  });
}

async function voisines(tx: Tx, operationId: number) {
  const { projetId } = await tx.operation.findUniqueOrThrow({ where: { id: operationId } });
  return tx.operation.findMany({ where: { projetId }, orderBy: PAR_ORDRE, select: { id: true, ordre: true } });
}

export async function deplacerOperation(base: Base, id: number, sens: "haut" | "bas") {
  await base.$transaction(async (tx) => {
    await operationModifiable(tx, id);
    const liste = await voisines(tx, id);
    const voisine = liste[liste.findIndex((o) => o.id === id) + (sens === "haut" ? -1 : 1)];
    if (voisine) for (const { id: x, ordre } of placer(liste, id, voisine.id)) await tx.operation.update({ where: { id: x }, data: { ordre } });
  });
}

export async function placerOperation(base: Base, id: number, cibleId: number) {
  await base.$transaction(async (tx) => {
    await operationModifiable(tx, id);
    for (const { id: x, ordre } of placer(await voisines(tx, id), id, cibleId)) await tx.operation.update({ where: { id: x }, data: { ordre } });
  });
}

/** Lines of the daily tracking with hours. The others only hold a remark. */
const AVEC_HEURES = { OR: [{ heuresTravaillees: { gt: 0 } }, { heuresPerdues: { gt: 0 } }] };

export async function supprimerOperation(base: Base, id: number) {
  await base.$transaction(async (tx) => {
    await operationModifiable(tx, id);
    if (await tx.saisie.count({ where: { operationId: id, ...AVEC_HEURES } })) {
      throw new ErreurMetier("Des heures sont enregistrées sur cette opération : elle ne peut pas être supprimée.");
    }
    await tx.saisie.deleteMany({ where: { operationId: id } }); // remarks only
    const { projetId } = await tx.operation.delete({ where: { id } });
    await retirerGroupesVides(tx, projetId);
  });
}

export async function bloquer(base: Base, id: number, bloquee: boolean) {
  await base.$transaction(async (tx) => {
    await operationModifiable(tx, id);
    // Lost hours alone do not start an operation.
    const o = await tx.operation.findUniqueOrThrow({ where: { id }, include: { _count: { select: { saisies: { where: { heuresTravaillees: { gt: 0 } } } } } } });
    if (o.statut === "TERMINEE") throw new ErreurMetier("Cette opération est terminée.");
    const commencee = o.debutReel !== null || o._count.saisies > 0;
    if (bloquee) await tx.operation.update({ where: { id }, data: { statut: "BLOQUEE" } });
    else if (o.statut === "BLOQUEE") await tx.operation.update({ where: { id }, data: { statut: commencee ? "EN_COURS" : "A_FAIRE" } });
  });
}

// ---------------------------------------------------------------- Life of a project

function modifier(donnees: DonneesPlanning, id: number, changement: Changement): DonneesPlanning {
  const projets = donnees.projets.map((p) => {
    if (p.id !== id) return p;
    switch (changement.type) {
      case "lancer":
        return { ...p, statut: "EN_COURS" as const, lanceLe: donnees.aujourdhui };
      case "priorite":
        return { ...p, priorite: changement.priorite };
      case "pause":
        return { ...p, statut: changement.pause ? ("EN_PAUSE" as const) : ("EN_COURS" as const) };
    }
  });
  return { ...donnees, projets };
}

export interface LigneApercu {
  projetId: number;
  numero: string;
  /** Null = "à confirmer". */
  avant: Jour | null;
  apres: Jour | null;
  /** Working days: positive when the project ends later. */
  ecart: number | null;
}

/** The effect of a change on every project whose end moves, and on the changed one. Writes nothing. */
export async function apercu(base: Base, id: number, changement: Changement, aujourdhui: Jour): Promise<LigneApercu[]> {
  const donnees = await charger(base, aujourdhui);
  const avant = planifier(donnees);
  const apres = planifier(modifier(donnees, id, changement));
  const calendrier = creerCalendrier(donnees);
  return donnees.projets.flatMap((p) => {
    const a = avant.projets.find((x) => x.projetId === p.id)!.fin;
    const b = apres.projets.find((x) => x.projetId === p.id)!.fin;
    if (p.id !== id && a === b) return [];
    return [{ projetId: p.id, numero: p.numero, avant: a, apres: b, ecart: a && b ? calendrier.ecart(a, b) : null }];
  });
}

async function statut(base: Base, id: number) {
  return base.projet.findUniqueOrThrow({ where: { id }, include: { _count: { select: { operations: true } } } });
}

/** Saves "Fin prévue au départ", which never changes afterwards. */
export async function lancer(base: Base, id: number, aujourdhui: Jour) {
  const projet = await statut(base, id);
  if (projet.statut !== "PLANIFIE") throw new ErreurMetier("Ce projet est déjà lancé.");
  if (projet.archiveLe) throw new ErreurMetier("Ce projet est archivé.");
  if (!projet._count.operations) throw new ErreurMetier("Ce projet n’a aucune opération.");
  const planning = planifier(modifier(await charger(base, aujourdhui), id, { type: "lancer" }));
  const fin = planning.projets.find((p) => p.projetId === id)!.fin;
  const { count } = await base.projet.updateMany({
    where: { id, statut: "PLANIFIE" },
    data: { statut: "EN_COURS", lanceLe: versBase(aujourdhui), finPrevueDepart: fin ? versBase(fin) : null },
  });
  if (!count) throw new ErreurMetier("Ce projet est déjà lancé.");
}

export async function changerPriorite(base: Base, id: number, priorite: Priorite) {
  await base.$transaction(async (tx) => {
    await projetModifiable(tx, id);
    const { priorite: ancienne } = await tx.projet.findUniqueOrThrow({ where: { id } });
    if (ancienne === priorite) return;
    await tx.projet.update({ where: { id }, data: { priorite } });
    await tx.changementPriorite.create({ data: { projetId: id, ancienne, nouvelle: priorite } });
  });
}

export async function mettreEnPause(base: Base, id: number, pause: boolean) {
  const { count } = await base.projet.updateMany({
    where: { id, statut: pause ? "EN_COURS" : "EN_PAUSE" },
    data: { statut: pause ? "EN_PAUSE" : "EN_COURS" },
  });
  if (!count) throw new ErreurMetier(pause ? "Seul un projet en cours peut être mis en pause." : "Ce projet n’est pas en pause.");
}

export async function livrer(base: Base, id: number, aujourdhui: Jour) {
  const projet = await statut(base, id);
  if (projet.statut !== "EN_COURS" && projet.statut !== "EN_PAUSE") throw new ErreurMetier("Seul un projet lancé peut être livré.");
  if (await base.operation.count({ where: { projetId: id, statut: { not: "TERMINEE" } } })) {
    throw new ErreurMetier("Des opérations ne sont pas terminées.");
  }
  await base.projet.update({ where: { id }, data: { statut: "LIVRE", livreLe: versBase(aujourdhui) } });
}

/** False as soon as hours are recorded, or an operation is started, finished or re-estimated. */
export async function sansTravailEnregistre(base: Base | Tx, id: number) {
  const avecTravail = await base.operation.count({
    where: {
      projetId: id,
      OR: [{ saisies: { some: AVEC_HEURES } }, { debutReel: { not: null } }, { finReelle: { not: null } }, { heuresRestantes: { not: null } }],
    },
  });
  return avecTravail === 0;
}

/** For tests and mistakes only: recorded work is never lost, such a project is archived. */
export async function supprimer(base: Base, id: number) {
  await base.$transaction(async (tx) => {
    if (!(await tx.projet.findUnique({ where: { id } }))) throw new ErreurMetier("Ce projet n’existe plus.");
    if (!(await sansTravailEnregistre(tx, id))) {
      throw new ErreurMetier("Du travail a été enregistré sur ce projet : il ne peut pas être supprimé, seulement archivé après livraison.");
    }
    await tx.saisie.deleteMany({ where: { operation: { projetId: id } } }); // remarks only
    // The operations first: a piece that still has operations cannot be removed.
    await tx.operation.deleteMany({ where: { projetId: id } });
    await tx.projet.delete({ where: { id } });
  });
}

export async function archiver(base: Base, id: number, archive: boolean) {
  const projet = await statut(base, id);
  if (archive && (projet.statut === "EN_COURS" || projet.statut === "EN_PAUSE")) {
    throw new ErreurMetier("Ce projet est en cours : livrez-le avant de l’archiver.");
  }
  await base.projet.update({ where: { id }, data: { archiveLe: archive ? new Date() : null } });
}
