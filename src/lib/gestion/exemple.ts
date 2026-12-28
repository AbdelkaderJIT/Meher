// The example of the reference file, marked "exemple" so that it can be removed.
// Loading is one transaction: all of it, or nothing.
import type { PrismaClient } from "@/generated/prisma/client";
import donnees from "../../../donnees-exemple/chaudiere-vapeur-2t.json";
import { ErreurMetier } from "./erreur";

export async function charger(base: PrismaClient) {
  await base.$transaction(
    async (tx) => {
      if (await tx.modele.count({ where: { exemple: true } })) return; // already loaded, even if renamed
      const existant = await tx.modele.findUnique({ where: { nom: donnees.modele.nom } });
      if (existant) throw new ErreurMetier(`Un modèle « ${existant.nom} » existe déjà : l’exemple n’a pas été chargé.`);

      const pris = [
        ...(await tx.ouvrier.findMany({ where: { exemple: false, nom: { in: donnees.ouvriers.map((o) => o.nom) } } })),
        ...(await tx.machine.findMany({ where: { exemple: false, nom: { in: donnees.machines } } })),
      ];
      if (pris.length) throw new ErreurMetier(`Ces noms existent déjà : ${pris.map((p) => p.nom).join(", ")}. L’exemple n’a pas été chargé.`);

      const metiers = new Map((await tx.metier.findMany()).map((m) => [m.nom, m.id]));
      for (const nom of new Set([...donnees.ouvriers.map((o) => o.metier), ...donnees.operations.map((o) => o.metier)])) {
        if (metiers.has(nom)) continue;
        metiers.set(nom, (await tx.metier.create({ data: { nom, ordre: metiers.size + 1, necessiteOuvrier: nom !== "Machine seule" } })).id);
      }

      for (const o of donnees.ouvriers) {
        await tx.ouvrier.upsert({ where: { nom: o.nom }, update: {}, create: { nom: o.nom, metierId: metiers.get(o.metier)!, exemple: true } });
      }
      const machines = new Map<string, number>();
      for (const nom of donnees.machines) machines.set(nom, (await tx.machine.upsert({ where: { nom }, update: {}, create: { nom, exemple: true } })).id);

      const modele = await tx.modele.create({
        data: { nom: donnees.modele.nom, exemple: true, caracteristiques: { create: donnees.modele.caracteristiques.map((c, ordre) => ({ ...c, ordre })) } },
      });
      const pieces = new Map<string, number>();
      const ensembles = new Map<string, number>();
      const operations = new Map<number, number>();
      for (const [ordre, o] of donnees.operations.entries()) {
        if (!ensembles.has(o.ensemble)) {
          ensembles.set(o.ensemble, (await tx.modeleEnsemble.create({ data: { modeleId: modele.id, nom: o.ensemble, ordre: ensembles.size } })).id);
        }
        const cle = `${o.ensemble}\n${o.piece}`;
        if (!pieces.has(cle)) {
          pieces.set(cle, (await tx.modelePiece.create({ data: { ensembleId: ensembles.get(o.ensemble)!, nom: o.piece, ordre: pieces.size } })).id);
        }
        const cree = await tx.modeleOperation.create({
          data: {
            modeleId: modele.id,
            pieceId: pieces.get(cle)!,
            ordre,
            numero: o.numero,
            nom: o.nom,
            metierId: metiers.get(o.metier)!,
            heuresPrevues: o.heuresPrevues,
            machineId: o.machine ? machines.get(o.machine)! : null,
            matiere: o.matiere,
          },
        });
        operations.set(o.numero, cree.id);
      }
      await tx.modeleOperationDependance.createMany({
        data: donnees.operations.flatMap((o) => o.dependances.map((n) => ({ operationId: operations.get(o.numero)!, dependDeId: operations.get(n)! }))),
      });
    },
    { timeout: 60_000 },
  );
}

export async function supprimer(base: PrismaClient) {
  await base.$transaction(
    async (tx) => {
      if (await tx.projet.count({ where: { exemple: false, modele: { exemple: true } } })) {
        throw new ErreurMetier("Un de vos projets utilise le modèle d’exemple : rien n’a été supprimé.");
      }
      const reel = { modele: { exemple: false } };
      const utilises = [
        ...(await tx.ouvrier.findMany({
          where: { exemple: true, OR: [{ affectations: { some: { operation: { projet: { exemple: false } } } } }, { saisies: { some: { operation: { projet: { exemple: false } } } } }] },
        })),
        ...(await tx.machine.findMany({
          where: { exemple: true, OR: [{ operations: { some: { projet: { exemple: false } } } }, { modeleOperations: { some: reel } }] },
        })),
      ];
      if (utilises.length) {
        throw new ErreurMetier(`Vos données utilisent : ${utilises.map((u) => u.nom).join(", ")}. Rien n’a été supprimé.`);
      }

      const projet = { projet: { exemple: true } };
      await tx.saisie.deleteMany({ where: { operation: projet } });
      await tx.operation.deleteMany({ where: projet });
      await tx.projet.deleteMany({ where: { exemple: true } });
      await tx.jourValide.deleteMany({ where: { exemple: true } });
      await tx.modeleOperation.deleteMany({ where: { modele: { exemple: true } } });
      await tx.modele.deleteMany({ where: { exemple: true } });
      await tx.indisponibilite.deleteMany({ where: { OR: [{ ouvrier: { exemple: true } }, { machine: { exemple: true } }] } });
      await tx.ouvrier.deleteMany({ where: { exemple: true } });
      await tx.machine.deleteMany({ where: { exemple: true } });
    },
    { timeout: 60_000 },
  );
}
