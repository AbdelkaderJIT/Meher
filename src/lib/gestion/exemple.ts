// The example of the reference file, marked "exemple" so that it can be removed.
// Loading is one transaction: all of it, or nothing.
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { versBase } from "@/lib/dates";
import type { StatutOperation } from "@/lib/planning/types";
import donnees from "../../../donnees-exemple/chaudiere-vapeur-2t.json";
import { ErreurMetier } from "./erreur";

type Tx = Prisma.TransactionClient;

async function chargerModele(tx: Tx) {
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
}

// The dates of the reference file. Creation and assignment days are fixed, so
// that the planning gives the expected results whenever the example is loaded.
const SAISI_LE = "2026-12-28";
const SEMAINE_SUIVIE = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"];
const FIN_PREVUE_DEPART = "2027-02-17"; // test A of the specification
const HEURES = 8;

interface Suivie {
  suiviDebut?: number; // hours since the morning of 04/01/2027, lost hours included
  suiviFin?: number;
}

/** The hours of one tracked operation, day by day. Lost hours go on the first full day. */
function journees({ suiviDebut = 0, suiviFin = 0 }: Suivie, perdues: number) {
  const jours = SEMAINE_SUIVIE.map((date, i) => ({ date, heures: Math.min(suiviFin, (i + 1) * HEURES) - Math.max(suiviDebut, i * HEURES), perdues: 0 })).filter(
    (j) => j.heures > 0,
  );
  const touchee = jours.find((j) => j.heures >= perdues);
  if (perdues && touchee) {
    touchee.perdues = perdues;
    touchee.heures -= perdues;
  }
  return jours;
}

async function chargerProjet(tx: Tx) {
  if (await tx.projet.count({ where: { exemple: true } })) return;
  const { numero, client, numeroCommande, dateDebut, livraisonPromise } = donnees.projet;
  if (await tx.projet.count({ where: { numero } })) throw new ErreurMetier(`Un projet « ${numero} » existe déjà : l’exemple n’a pas été chargé.`);

  const idPar = async (noms: string[], lignes: { id: number; nom: string }[]) => {
    const ids = new Map(lignes.map((l) => [l.nom, l.id]));
    const absents = noms.filter((n) => !ids.has(n));
    if (absents.length) throw new ErreurMetier(`Introuvable : ${absents.join(", ")}. Le projet d’exemple n’a pas été chargé.`);
    return ids;
  };
  const ouvriers = await idPar(donnees.ouvriers.map((o) => o.nom), await tx.ouvrier.findMany());
  const machines = await idPar(donnees.machines, await tx.machine.findMany());
  const metiers = await idPar([...new Set(donnees.operations.map((o) => o.metier))], await tx.metier.findMany());
  const causes = new Map((await tx.causeTempsPerdu.findMany()).map((c) => [c.nom, c.id]));
  const modele = await tx.modele.findFirstOrThrow({ where: { exemple: true }, include: { operations: true } });

  const projet = await tx.projet.create({
    data: {
      numero,
      client,
      numeroCommande,
      modeleId: modele.id,
      statut: "EN_COURS",
      dateDebut: versBase(dateDebut),
      livraisonPromise: versBase(livraisonPromise),
      lanceLe: versBase(SAISI_LE),
      finPrevueDepart: versBase(FIN_PREVUE_DEPART),
      exemple: true,
      caracteristiques: { create: donnees.modele.caracteristiques.map((c, ordre) => ({ ...c, ordre })) },
    },
  });

  const ensembles = new Map<string, number>();
  const pieces = new Map<string, number>();
  const operations = new Map<number, number>();
  for (const [ordre, o] of donnees.operations.entries()) {
    if (!ensembles.has(o.ensemble)) {
      ensembles.set(o.ensemble, (await tx.ensemble.create({ data: { projetId: projet.id, nom: o.ensemble, ordre: ensembles.size } })).id);
    }
    const cle = `${o.ensemble}\n${o.piece}`;
    if (!pieces.has(cle)) {
      pieces.set(cle, (await tx.piece.create({ data: { ensembleId: ensembles.get(o.ensemble)!, nom: o.piece, ordre: pieces.size } })).id);
    }
    const machineId = o.machine ? machines.get(o.machine)! : null;
    const cree = await tx.operation.create({
      data: {
        projetId: projet.id,
        pieceId: pieces.get(cle)!,
        modeleOperationId: modele.operations.find((m) => m.numero === o.numero)?.id ?? null,
        ordre,
        numero: o.numero,
        nom: o.nom,
        metierId: metiers.get(o.metier)!,
        heuresPrevues: o.heuresPrevues,
        statut: o.statut as StatutOperation,
        debutReel: o.debutReel ? versBase(o.debutReel) : null,
        finReelle: o.finReelle ? versBase(o.finReelle) : null,
        machineId,
        machineAffecteeLe: machineId === null ? null : versBase(SAISI_LE),
        matiere: o.matiere,
        creeeLe: versBase(SAISI_LE),
        ouvriers: { create: o.ouvriers.map((nom, i) => ({ ouvrierId: ouvriers.get(nom)!, ordre: i, affecteLe: versBase(SAISI_LE) })) },
      },
    });
    operations.set(o.numero, cree.id);
    await tx.saisie.createMany({
      data: journees(o as Suivie, o.heuresPerdues).map((j) => ({
        date: versBase(j.date),
        operationId: cree.id,
        ouvrierId: o.ouvriers[0] ? ouvriers.get(o.ouvriers[0])! : null,
        heuresTravaillees: j.heures,
        heuresPerdues: j.perdues,
        causeId: j.perdues && o.cause ? causes.get(o.cause)! : null,
        machineId,
      })),
    });
  }
  await tx.operationDependance.createMany({
    data: donnees.operations.flatMap((o) => o.dependances.map((n) => ({ operationId: operations.get(o.numero)!, dependDeId: operations.get(n)! }))),
  });
  // Real validated days are left as they are.
  await tx.jourValide.createMany({ data: SEMAINE_SUIVIE.map((date) => ({ date: versBase(date), exemple: true })), skipDuplicates: true });
}

export async function charger(base: PrismaClient) {
  await base.$transaction(
    async (tx) => {
      await chargerModele(tx);
      await chargerProjet(tx);
    },
    { timeout: 120_000 },
  );
}

async function effacerProjet(tx: Tx) {
  const projet = { projet: { exemple: true } };
  await tx.saisie.deleteMany({ where: { operation: projet } });
  await tx.operation.deleteMany({ where: projet });
  await tx.projet.deleteMany({ where: { exemple: true } });
  await tx.jourValide.deleteMany({ where: { exemple: true } });
}

/** The project and its tracking only: the model, workers and machines stay. */
export async function supprimerProjet(base: PrismaClient) {
  await base.$transaction(effacerProjet, { timeout: 60_000 });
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
          where: {
            exemple: true,
            OR: [{ operations: { some: { projet: { exemple: false } } } }, { modeleOperations: { some: reel } }, { saisies: { some: { operation: { projet: { exemple: false } } } } }],
          },
        })),
      ];
      if (utilises.length) {
        throw new ErreurMetier(`Vos données utilisent : ${utilises.map((u) => u.nom).join(", ")}. Rien n’a été supprimé.`);
      }

      await effacerProjet(tx);
      await tx.modeleOperation.deleteMany({ where: { modele: { exemple: true } } });
      await tx.modele.deleteMany({ where: { exemple: true } });
      await tx.indisponibilite.deleteMany({ where: { OR: [{ ouvrier: { exemple: true } }, { machine: { exemple: true } }] } });
      await tx.ouvrier.deleteMany({ where: { exemple: true } });
      await tx.machine.deleteMany({ where: { exemple: true } });
    },
    { timeout: 60_000 },
  );
}
