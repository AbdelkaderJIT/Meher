// Boiler templates. No "server-only": the command line scripts use this code too.
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { z } from "zod";
import { NOUVELLE, placer, resoudreDependances } from "./dependances";
import { ErreurMetier } from "./erreur";
import type * as S from "./schemas";

type Base = PrismaClient;
type Tx = Prisma.TransactionClient;
export type SaisieOperation = z.output<typeof S.Operation>;

const PAR_ORDRE = [{ ordre: "asc" as const }, { id: "asc" as const }];

/** Average real person-hours of each model operation, on delivered projects. */
async function tempsReels(base: Base | Tx, modeleOperationIds: number[]) {
  const faites = await base.operation.findMany({
    where: { modeleOperationId: { in: modeleOperationIds }, statut: "TERMINEE", projet: { statut: "LIVRE" } },
    select: { modeleOperationId: true, saisies: { select: { heuresTravaillees: true } } },
  });
  const durees = new Map<number, number[]>();
  for (const { modeleOperationId, saisies } of faites) {
    const heures = saisies.reduce((total, s) => total + Number(s.heuresTravaillees), 0);
    // Finished without any hour recorded says nothing about its duration.
    if (heures > 0) durees.set(modeleOperationId!, [...(durees.get(modeleOperationId!) ?? []), heures]);
  }
  return new Map(
    [...durees].map(([id, d]) => [id, { heures: Math.round((d.reduce((a, b) => a + b, 0) / d.length) * 100) / 100, projets: d.length }]),
  );
}

export async function lire(base: Base, id: number) {
  const modele = await base.modele.findUnique({
    where: { id },
    include: {
      caracteristiques: { orderBy: PAR_ORDRE },
      operations: {
        orderBy: PAR_ORDRE,
        include: { piece: { include: { ensemble: true } }, dependances: { include: { dependDe: true } } },
      },
      _count: { select: { projets: true } },
    },
  });
  if (!modele) return null;
  const reels = await tempsReels(base, modele.operations.map((o) => o.id));
  return {
    id: modele.id,
    nom: modele.nom,
    actif: modele.actif,
    projets: modele._count.projets,
    caracteristiques: modele.caracteristiques.map(({ nom, valeur }) => ({ nom, valeur })),
    operations: modele.operations.map((o) => ({
      id: o.id,
      numero: o.numero,
      ensemble: o.piece.ensemble.nom,
      piece: o.piece.nom,
      nom: o.nom,
      metierId: o.metierId,
      heuresPrevues: Number(o.heuresPrevues),
      apres: o.dependances.map((d) => d.dependDe.numero).sort((a, b) => a - b),
      machineId: o.machineId,
      matiere: o.matiere,
      reel: reels.get(o.id) ?? null,
    })),
  };
}

export async function creer(base: Base, nom: string) {
  return (await base.modele.create({ data: { nom } })).id;
}
export async function renommer(base: Base, id: number, nom: string) {
  await base.modele.update({ where: { id }, data: { nom } });
}
export async function activer(base: Base, id: number, actif: boolean) {
  await base.modele.update({ where: { id }, data: { actif } });
}

export async function enregistrerCaracteristiques(base: Base, modeleId: number, lignes: { nom: string; valeur: string }[]) {
  await base.$transaction([
    base.modeleCaracteristique.deleteMany({ where: { modeleId } }),
    base.modeleCaracteristique.createMany({ data: lignes.map((l, ordre) => ({ ...l, modeleId, ordre })) }),
  ]);
}

/** The ensemble and pièce typed by the user, created when they are new. */
async function trouverPiece(tx: Tx, modeleId: number, ensemble: string, piece: string) {
  const e =
    (await tx.modeleEnsemble.findUnique({ where: { modeleId_nom: { modeleId, nom: ensemble } } })) ??
    (await tx.modeleEnsemble.create({ data: { modeleId, nom: ensemble, ordre: await tx.modeleEnsemble.count({ where: { modeleId } }) } }));
  return (
    (await tx.modelePiece.findUnique({ where: { ensembleId_nom: { ensembleId: e.id, nom: piece } } })) ??
    (await tx.modelePiece.create({ data: { ensembleId: e.id, nom: piece, ordre: await tx.modelePiece.count({ where: { ensembleId: e.id } }) } }))
  );
}

async function retirerGroupesVides(tx: Tx, modeleId: number) {
  await tx.modelePiece.deleteMany({ where: { ensemble: { modeleId }, operations: { none: {} } } });
  await tx.modeleEnsemble.deleteMany({ where: { modeleId, pieces: { none: {} } } });
}

/** Adds (id null) or changes an operation. A new one goes after the last operation of its pièce. */
export async function enregistrerOperation(base: Base, modeleId: number, id: number | null, saisie: SaisieOperation) {
  const { numero, ensemble, piece, apres, ...champs } = saisie;
  await base.$transaction(async (tx) => {
    const operations = await tx.modeleOperation.findMany({ where: { modeleId }, orderBy: PAR_ORDRE, include: { dependances: true } });
    if (id && !operations.some((o) => o.id === id)) throw new ErreurMetier("Cette opération n’existe plus.");
    const autres = operations.filter((o) => o.id !== id);
    const moi = id ?? NOUVELLE;
    const dependances = resoudreDependances(autres, moi, numero, apres, "modèle");

    const pieceId = (await trouverPiece(tx, modeleId, ensemble, piece)).id;
    const data = { ...champs, numero, pieceId };
    let operationId = id;
    if (operationId) {
      await tx.modeleOperation.update({ where: { id: operationId }, data });
      await tx.modeleOperationDependance.deleteMany({ where: { operationId } });
    } else {
      // Few queries: the hosted database is far. Only what follows is shifted.
      const derniere = operations.findLast((o) => o.pieceId === pieceId) ?? operations.at(-1);
      const ordre = derniere ? derniere.ordre + 1 : 0;
      await tx.modeleOperation.updateMany({ where: { modeleId, ordre: { gte: ordre } }, data: { ordre: { increment: 1 } } });
      operationId = (await tx.modeleOperation.create({ data: { ...data, modeleId, ordre } })).id;
    }
    await tx.modeleOperationDependance.createMany({ data: dependances.map((dependDeId) => ({ operationId, dependDeId })) });
    await retirerGroupesVides(tx, modeleId);
  });
}

/** Changes the position only, never the numbers. */
export async function deplacerOperation(base: Base, id: number, sens: "haut" | "bas") {
  await base.$transaction(async (tx) => {
    const { modeleId } = await tx.modeleOperation.findUniqueOrThrow({ where: { id } });
    const liste = await tx.modeleOperation.findMany({ where: { modeleId }, orderBy: PAR_ORDRE, select: { id: true, ordre: true } });
    const de = liste.findIndex((o) => o.id === id);
    const voisine = liste[sens === "haut" ? de - 1 : de + 1];
    if (!voisine) return;
    await tx.modeleOperation.update({ where: { id }, data: { ordre: voisine.ordre } });
    await tx.modeleOperation.update({ where: { id: voisine.id }, data: { ordre: liste[de]!.ordre } });
  });
}

/** Drag and drop. */
export async function placerOperation(base: Base, id: number, cibleId: number) {
  await base.$transaction(async (tx) => {
    const { modeleId } = await tx.modeleOperation.findUniqueOrThrow({ where: { id } });
    const liste = await tx.modeleOperation.findMany({ where: { modeleId }, orderBy: PAR_ORDRE, select: { id: true, ordre: true } });
    for (const { id: x, ordre } of placer(liste, id, cibleId)) await tx.modeleOperation.update({ where: { id: x }, data: { ordre } });
  });
}

export async function supprimerOperation(base: Base, id: number) {
  await base.$transaction(async (tx) => {
    const { modeleId } = await tx.modeleOperation.delete({ where: { id } });
    await retirerGroupesVides(tx, modeleId);
  });
}

/** Takes the average real time as the new standard time: only when the user asks. */
export async function actualiserTemps(base: Base, operationId: number) {
  await base.$transaction(async (tx) => {
    const reel = (await tempsReels(tx, [operationId])).get(operationId);
    if (!reel) throw new ErreurMetier("Aucun temps réel n’est encore connu pour cette opération.");
    await tx.modeleOperation.update({ where: { id: operationId }, data: { heuresPrevues: reel.heures } });
  });
}

export async function dupliquer(base: Base, id: number) {
  const source = await lire(base, id);
  if (!source) throw new ErreurMetier("Ce modèle n’existe plus.");
  let nom = `${source.nom} (copie)`;
  for (let n = 2; await base.modele.findUnique({ where: { nom } }); n++) nom = `${source.nom} (copie ${n})`;

  return base.$transaction(async (tx) => {
    const copie = await tx.modele.create({ data: { nom, caracteristiques: { create: source.caracteristiques.map((c, ordre) => ({ ...c, ordre })) } } });
    const nouveaux = new Map<number, number>();
    for (const [ordre, o] of source.operations.entries()) {
      const piece = await trouverPiece(tx, copie.id, o.ensemble, o.piece);
      const { numero, nom: nomOperation, metierId, heuresPrevues, machineId, matiere } = o;
      const cree = await tx.modeleOperation.create({
        data: { modeleId: copie.id, pieceId: piece.id, ordre, numero, nom: nomOperation, metierId, heuresPrevues, machineId, matiere },
      });
      nouveaux.set(numero, cree.id);
    }
    await tx.modeleOperationDependance.createMany({
      data: source.operations.flatMap((o) => o.apres.map((n) => ({ operationId: nouveaux.get(o.numero)!, dependDeId: nouveaux.get(n)! }))),
    });
    return copie.id;
  }, { timeout: 30_000 });
}

export async function supprimer(base: Base, id: number) {
  await base.$transaction(async (tx) => {
    if (await tx.projet.count({ where: { modeleId: id } })) throw new ErreurMetier("Ce modèle est utilisé par un projet. Désactivez-le.");
    await tx.modeleOperation.deleteMany({ where: { modeleId: id } }); // first: they hold back the pièces
    await tx.modele.delete({ where: { id } });
  });
}
