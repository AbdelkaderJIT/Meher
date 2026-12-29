import { afterAll, beforeEach, describe, expect, it } from "vitest";
import * as exemple from "@/lib/gestion/exemple";
import { calculer } from "@/lib/gestion/planning";
import { vueProjet } from "@/lib/gestion/vue";
import * as projets from "@/lib/gestion/projets";
import { bilanProjet } from "@/lib/planning/suivi";
import { baseDeTest, vider } from "../base";

const base = baseDeTest();
afterAll(async () => base.$disconnect());
beforeEach(async () => vider(base));

const AUJOURDHUI = "2026-12-28";

const projetExemple = async () => base.projet.findUniqueOrThrow({ where: { numero: "P-2027-001" } });
const resultat = async (id: number, jour = "2027-01-11") => {
  const { planning } = await calculer(base, jour);
  return planning.projets.find((p) => p.projetId === id)!;
};
const operation = async (projetId: number, numero: number) =>
  base.operation.findUniqueOrThrow({ where: { projetId_numero: { projetId, numero } }, include: { ouvriers: true, dependances: true } });
const modeleExemple = async () => base.modele.findFirstOrThrow({ where: { exemple: true } });
const fiche = (autres: Partial<projets.SaisieProjet> = {}): projets.SaisieProjet => ({
  numero: "P-2027-010",
  client: "Client",
  numeroCommande: "",
  priorite: "NORMALE",
  dateDebut: "2027-01-04",
  livraisonPromise: null,
  remarques: "",
  ...autres,
});

describe("example project", () => {
  beforeEach(async () => exemple.charger(base));

  it("gives test B of the specification from the database", async () => {
    const { id } = await projetExemple();
    const r = await resultat(id);
    expect([r.heureFin, r.fin]).toEqual([270, "2027-02-18"]);
    const marges = Object.fromEntries(r.operations.filter((o) => o.marge).map((o) => [o.numero, o.marge]));
    expect(marges).toEqual({ 150: 21, 190: 22, 200: 22, 210: 21, 380: 147 });
    const bilan = bilanProjet((await projets.lire(base, id))!.operations);
    expect([bilan.heuresPrevues, bilan.heuresReelles, bilan.depassement, bilan.tempsPerdu]).toEqual([466, 156, 2, 8]);
    expect(bilan.tempsPerduParCause).toEqual({ Maladie: 8 });
    expect(Math.round(bilan.avancement * 100)).toBe(32);
  });

  it("keeps the initial end date of the specification and never exceeds a working day", async () => {
    const p = await projetExemple();
    expect([p.statut, p.finPrevueDepart?.toISOString().slice(0, 10), p.exemple]).toEqual(["EN_COURS", "2027-02-17", true]);
    const parJour = await base.saisie.groupBy({ by: ["ouvrierId", "date"], _sum: { heuresTravaillees: true, heuresPerdues: true } });
    for (const j of parJour) expect(Number(j._sum.heuresTravaillees) + Number(j._sum.heuresPerdues)).toBeLessThanOrEqual(8);
    expect(await base.jourValide.count({ where: { exemple: true } })).toBe(5);
  });

  it("adds the project when only the model was loaded before, and only once", async () => {
    await base.saisie.deleteMany();
    await base.operation.deleteMany();
    await base.projet.deleteMany();
    await exemple.charger(base);
    await exemple.charger(base);
    expect(await base.projet.count()).toBe(1);
    expect(await base.modele.count()).toBe(1);
    expect(await base.operation.count()).toBe(45);
  });

  it("is removed completely", async () => {
    await exemple.supprimer(base);
    expect([await base.projet.count(), await base.saisie.count(), await base.jourValide.count(), await base.ouvrier.count()]).toEqual([0, 0, 0, 0]);
  });
});

describe("creating a project", () => {
  let modeleId: number;
  beforeEach(async () => {
    await exemple.charger(base);
    await exemple.supprimerProjet(base);
    modeleId = (await modeleExemple()).id;
  });

  it("copies the model, which then changes independently", async () => {
    const id = await projets.creer(base, { ...fiche(), modeleId }, AUJOURDHUI);
    const p = (await projets.lire(base, id))!;
    expect(p.operations).toHaveLength(45);
    expect(p.caracteristiques).toHaveLength(10);
    const op30 = await operation(id, 30);
    expect(op30.dependances).toHaveLength(1);
    expect(op30.creeeLe.toISOString().slice(0, 10)).toBe(AUJOURDHUI);
    expect(op30.machineAffecteeLe?.toISOString().slice(0, 10)).toBe(AUJOURDHUI);
    expect(op30.modeleOperationId).not.toBeNull();

    await base.modeleOperation.updateMany({ where: { numero: 30 }, data: { nom: "Modifié", heuresPrevues: 99 } });
    expect(Number((await operation(id, 30)).heuresPrevues)).toBe(8);
  });

  it("can start from nothing, and numbers projects by year", async () => {
    expect(await projets.prochainNumero(base, "2027")).toBe("P-2027-001");
    await projets.creer(base, { ...fiche({ numero: "P-2027-007" }), modeleId: null }, AUJOURDHUI);
    expect(await projets.prochainNumero(base, "2027")).toBe("P-2027-008");
    await expect(projets.creer(base, { ...fiche({ numero: "P-2027-007" }), modeleId: null }, AUJOURDHUI)).rejects.toThrow("Le numéro P-2027-007 est déjà utilisé.");
  });
});

describe("operations of a project", () => {
  let id: number;
  let soudeurs: number[];
  beforeEach(async () => {
    await exemple.charger(base);
    id = (await projetExemple()).id;
    soudeurs = (await base.ouvrier.findMany({ where: { nom: { startsWith: "Soudeur" } }, orderBy: { nom: "asc" } })).map((o) => o.id);
  });

  it("keeps the assignment day of the workers who stay", async () => {
    const op60 = await operation(id, 60);
    await projets.affecterOuvriers(base, op60.id, [soudeurs[0]!, soudeurs[1]!], "2027-01-11");
    const jours = (await operation(id, 60)).ouvriers.map((o) => [o.ouvrierId, o.affecteLe.toISOString().slice(0, 10)]);
    expect(jours.sort()).toEqual([[soudeurs[0], "2026-12-28"], [soudeurs[1], "2027-01-11"]]);
  });

  it("dates a machine only when it changes", async () => {
    const op30 = await operation(id, 30);
    await projets.affecterMachine(base, op30.id, op30.machineId, "2027-01-11");
    expect((await operation(id, 30)).machineAffecteeLe?.toISOString().slice(0, 10)).toBe("2026-12-28");
    await projets.affecterMachine(base, op30.id, null, "2027-01-11");
    expect((await operation(id, 30)).machineAffecteeLe).toBeNull();
  });

  it("adds rework without touching the model, and refuses a loop", async () => {
    const metierId = (await base.metier.findFirstOrThrow({ where: { nom: "Soudeur" } })).id;
    const saisie = { numero: 460, ensemble: "Contrôle", piece: "Reprise", nom: "Reprendre une soudure", metierId, heuresPrevues: 4, apres: [450], machineId: null, matiere: "", numeroPlan: "PL-1", remarques: "", ouvriers: [soudeurs[0]!] };
    await projets.enregistrerOperation(base, id, null, saisie, "2027-01-11");
    expect(await base.modeleOperation.count()).toBe(45);
    expect(await base.operation.count()).toBe(46);
    const op450 = await operation(id, 450);
    await expect(
      projets.enregistrerOperation(base, id, op450.id, { ...saisie, numero: 450, apres: [460] }, "2027-01-11"),
    ).rejects.toThrow(/Dépendance circulaire/);
  });

  it("refuses to delete an operation with tracked hours", async () => {
    await expect(projets.supprimerOperation(base, (await operation(id, 10)).id)).rejects.toThrow("Des heures sont enregistrées");
    await projets.supprimerOperation(base, (await operation(id, 450)).id);
    expect(await base.operation.count()).toBe(44);
  });

  it("moves an operation before another, keeping the numbers", async () => {
    await projets.placerOperation(base, (await operation(id, 30)).id, (await operation(id, 10)).id);
    expect((await projets.lire(base, id))!.operations.slice(0, 4).map((o) => o.numero)).toEqual([30, 10, 20, 40]);
    await projets.deplacerOperation(base, (await operation(id, 30)).id, "bas");
    expect((await projets.lire(base, id))!.operations.slice(0, 2).map((o) => o.numero)).toEqual([10, 30]);
  });

  it("blocks and unblocks, going back to the right status", async () => {
    const statut = async (n: number) => (await operation(id, n)).statut;
    for (const [n, avant] of [[380, "EN_COURS"], [390, "A_FAIRE"]] as const) {
      await projets.bloquer(base, (await operation(id, n)).id, true);
      expect(await statut(n)).toBe("BLOQUEE");
      expect((await resultat(id)).aConfirmer).toBe(true);
      await projets.bloquer(base, (await operation(id, n)).id, false);
      expect(await statut(n)).toBe(avant);
    }
    await expect(projets.bloquer(base, (await operation(id, 10)).id, true)).rejects.toThrow("terminée");
  });
});

describe("launching and priorities", () => {
  let modeleId: number;
  let id: number;
  beforeEach(async () => {
    await exemple.charger(base);
    modeleId = (await modeleExemple()).id;
    id = await projets.creer(base, { ...fiche({ priorite: "URGENTE" }), modeleId }, AUJOURDHUI);
    // A model holds no workers: give the new project those of the example, so that both compete.
    const exemplaires = await base.operation.findMany({ where: { projet: { exemple: true } }, include: { ouvriers: true } });
    for (const o of exemplaires) {
      await projets.affecterOuvriers(base, (await operation(id, o.numero)).id, o.ouvriers.map((a) => a.ouvrierId), AUJOURDHUI);
    }
  });

  it("shows the effect first, without changing anything", async () => {
    const lignes = await projets.apercu(base, id, { type: "lancer" }, "2027-01-11");
    expect(lignes.map((l) => l.numero)).toContain("P-2027-001");
    const autre = lignes.find((l) => l.numero === "P-2027-001")!;
    expect(autre.avant).toBe("2027-02-18");
    expect(autre.ecart).toBeGreaterThan(0);
    expect((await base.projet.findUniqueOrThrow({ where: { id } })).statut).toBe("PLANIFIE");
  });

  it("saves the initial end date once", async () => {
    await projets.lancer(base, id, "2027-01-11");
    const lance = await base.projet.findUniqueOrThrow({ where: { id } });
    expect(lance.statut).toBe("EN_COURS");
    expect(lance.lanceLe?.toISOString().slice(0, 10)).toBe("2027-01-11");
    expect(lance.finPrevueDepart?.toISOString().slice(0, 10)).toBe((await resultat(id)).fin);
    await expect(projets.lancer(base, id, "2027-02-01")).rejects.toThrow("déjà lancé");
  });

  it("refuses to launch an empty project", async () => {
    const vide = await projets.creer(base, { ...fiche({ numero: "P-2027-011" }), modeleId: null }, AUJOURDHUI);
    await expect(projets.lancer(base, vide, "2027-01-11")).rejects.toThrow("aucune opération");
  });

  it("records priority changes and pauses, without asking for validated days", async () => {
    await projets.lancer(base, id, "2027-01-11");
    await projets.changerPriorite(base, id, "HAUTE");
    await projets.changerPriorite(base, id, "HAUTE");
    expect(await base.changementPriorite.findMany({ select: { ancienne: true, nouvelle: true } })).toEqual([{ ancienne: "URGENTE", nouvelle: "HAUTE" }]);
    await projets.mettreEnPause(base, id, true);
    expect((await resultat(id, "2027-03-01")).aConfirmer).toBe(true);
    await projets.mettreEnPause(base, id, false);
    expect((await base.projet.findUniqueOrThrow({ where: { id } })).statut).toBe("EN_COURS");
  });

  it("delivers only finished projects and archives only idle ones", async () => {
    await expect(projets.livrer(base, id, "2027-03-01")).rejects.toThrow();
    const enCours = (await projetExemple()).id;
    await expect(projets.livrer(base, enCours, "2027-03-01")).rejects.toThrow("pas terminées");
    await expect(projets.archiver(base, enCours, true)).rejects.toThrow("en cours");
    await projets.archiver(base, id, true);
    const { planning } = await calculer(base, "2027-01-11");
    expect(planning.projets.map((p) => p.projetId)).toEqual([enCours]);
  });
});

describe("archived and example projects", () => {
  beforeEach(async () => exemple.charger(base));

  it("keeps the dates of an archived delivered project", async () => {
    const { id } = await projetExemple();
    const jour = new Date("2027-01-15T00:00:00Z");
    await base.operation.updateMany({ where: { projetId: id }, data: { statut: "TERMINEE", debutReel: new Date("2027-01-04T00:00:00Z"), finReelle: jour } });
    await projets.livrer(base, id, "2027-01-15");
    await projets.archiver(base, id, true);
    const vue = (await vueProjet(base, id, "2027-02-01"))!;
    expect(vue.resultat?.fin).toBe("2027-01-15");
    expect(vue.resultat?.operations[0]?.fin).toBe("2027-01-15");
    expect((await calculer(base, "2027-02-01")).planning.projets).toEqual([]);
  });

  it("removes the example project even when a real project uses the example model", async () => {
    const modeleId = (await modeleExemple()).id;
    await projets.creer(base, { ...fiche(), modeleId }, AUJOURDHUI);
    await exemple.supprimerProjet(base);
    expect((await base.projet.findMany()).map((p) => p.numero)).toEqual(["P-2027-010"]);
    expect([await base.jourValide.count(), await base.saisie.count()]).toEqual([0, 0]);
  });
});

describe("a delivered or archived project", () => {
  beforeEach(async () => exemple.charger(base));

  const instantane = async (projetId: number) => [
    await base.projet.findUniqueOrThrow({ where: { id: projetId }, select: { priorite: true, statut: true } }),
    await base.operation.findMany({ where: { projetId }, orderBy: { id: "asc" }, include: { ouvriers: true, dependances: true } }),
    await base.changementPriorite.count({ where: { projetId } }),
  ];
  const refuseTout = async (projetId: number) => {
    const [op10, op20] = [await operation(projetId, 10), await operation(projetId, 20)];
    const soudeur = (await base.ouvrier.findFirstOrThrow({ where: { nom: "Soudeur 1" } })).id;
    const saisie = {
      numero: 999, ensemble: "Calandre", piece: "Virole", nom: "Ajout", metierId: op10.metierId, heuresPrevues: 1,
      apres: [], machineId: null, matiere: "", numeroPlan: "", remarques: "", ouvriers: [],
    };
    const avant = await instantane(projetId);
    for (const changement of [
      () => projets.enregistrerOperation(base, projetId, null, saisie, AUJOURDHUI),
      () => projets.enregistrerOperation(base, projetId, op10.id, { ...saisie, numero: 10 }, AUJOURDHUI),
      () => projets.affecterOuvriers(base, op10.id, [soudeur], AUJOURDHUI),
      () => projets.affecterMachine(base, op10.id, null, AUJOURDHUI),
      () => projets.deplacerOperation(base, op20.id, "haut"),
      () => projets.placerOperation(base, op20.id, op10.id),
      () => projets.supprimerOperation(base, op20.id),
      () => projets.bloquer(base, op10.id, true),
      () => projets.changerPriorite(base, projetId, "URGENTE"),
    ]) {
      await expect(changement()).rejects.toThrow(/livré ou archivé/);
    }
    expect(await instantane(projetId)).toEqual(avant);
  };

  it("refuses every change once delivered", async () => {
    const { id } = await projetExemple();
    const jour = new Date("2027-01-15T00:00:00Z");
    await base.operation.updateMany({ where: { projetId: id }, data: { statut: "TERMINEE", debutReel: new Date("2027-01-04T00:00:00Z"), finReelle: jour } });
    await projets.livrer(base, id, "2027-01-15");
    await refuseTout(id);
  });

  it("refuses every change while archived", async () => {
    const id = await projets.creer(base, { ...fiche(), modeleId: (await modeleExemple()).id }, AUJOURDHUI);
    await projets.archiver(base, id, true);
    await refuseTout(id);
    await projets.archiver(base, id, false);
    await projets.changerPriorite(base, id, "URGENTE");
  });
});

describe("deleting a project", () => {
  beforeEach(async () => exemple.charger(base));

  const lancerDepuisModele = async () => {
    const modele = await modeleExemple();
    const id = await projets.creer(base, { ...fiche(), modeleId: modele.id }, AUJOURDHUI);
    await projets.lancer(base, id, AUJOURDHUI);
    await projets.changerPriorite(base, id, "URGENTE");
    return id;
  };

  it("removes a launched project with no recorded work, and nothing else", async () => {
    const compter = async () => [
      await base.projet.count(),
      await base.ensemble.count(),
      await base.piece.count(),
      await base.operation.count(),
      await base.operationDependance.count(),
      await base.operationOuvrier.count(),
      await base.changementPriorite.count(),
      await base.modeleOperation.count(),
      await base.ouvrier.count(),
      await base.saisie.count(),
    ];
    const avant = await compter();
    const id = await lancerDepuisModele();
    expect(await projets.sansTravailEnregistre(base, id)).toBe(true);
    await projets.supprimer(base, id);
    expect(await compter()).toEqual(avant);
  });

  it("is not held back by a remark without hours", async () => {
    const id = await lancerDepuisModele();
    const [op10, op20] = [await operation(id, 10), await operation(id, 20)];
    const note = (operationId: number) => base.saisie.create({ data: { date: new Date("2027-01-11T00:00:00Z"), operationId, remarque: "Plan à revoir" } });
    await note(op10.id);
    await note(op20.id);
    await projets.supprimerOperation(base, op10.id);
    expect(await projets.sansTravailEnregistre(base, id)).toBe(true);
    await projets.supprimer(base, id);
    expect(await base.saisie.count({ where: { operationId: { in: [op10.id, op20.id] } } })).toBe(0);
  });

  it("refuses a project with recorded hours", async () => {
    const { id } = await projetExemple();
    const avant = [await base.operation.count(), await base.saisie.count()];
    expect(await projets.sansTravailEnregistre(base, id)).toBe(false);
    await expect(projets.supprimer(base, id)).rejects.toThrow(/travail a été enregistré/);
    expect([await base.operation.count(), await base.saisie.count()]).toEqual(avant);
  });

  it("refuses a project with an operation finished or re-estimated, even without hours", async () => {
    const id = await lancerDepuisModele();
    const { id: operationId } = await operation(id, 10);
    const jour = new Date("2027-01-11T00:00:00Z");
    await base.operation.update({ where: { id: operationId }, data: { heuresRestantes: 5, heuresRestantesAu: jour } });
    await expect(projets.supprimer(base, id)).rejects.toThrow(/travail a été enregistré/);
    await base.operation.update({ where: { id: operationId }, data: { heuresRestantes: null, heuresRestantesAu: null, statut: "TERMINEE", finReelle: jour } });
    await expect(projets.supprimer(base, id)).rejects.toThrow(/travail a été enregistré/);
  });

  it("says when the project no longer exists", async () => {
    await expect(projets.supprimer(base, 999_999)).rejects.toThrow(/n’existe plus/);
  });
});
