import { execSync } from "node:child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as exemple from "@/lib/gestion/exemple";
import * as modeles from "@/lib/gestion/modeles";
import * as listes from "@/lib/gestion/listes";
import { baseDeTest, vider } from "../base";

const base = baseDeTest();
beforeAll(() => void execSync("npx prisma migrate deploy", { stdio: "pipe", env: process.env }), 60_000);
beforeEach(() => vider(base));
afterAll(() => base.$disconnect());

const SOUDEUR = 3;
const op = (numero: number, apres: number[] = [], autre: Partial<Parameters<typeof modeles.enregistrerOperation>[3]> = {}) => ({
  numero, ensemble: "Corps", piece: "Tôles", nom: `Op ${numero}`, metierId: SOUDEUR, heuresPrevues: 2, apres, machineId: null, matiere: "", ...autre,
});
const lignes = async (modeleId: number) => (await modeles.lire(base, modeleId))!.operations;
const resume = async (modeleId: number) => (await lignes(modeleId)).map((o) => `${o.numero}:${o.piece}:${o.apres.join("+")}`);

async function modele(...ops: ReturnType<typeof op>[]) {
  const id = await modeles.creer(base, "Vapeur");
  for (const o of ops) await modeles.enregistrerOperation(base, id, null, o);
  return id;
}

describe("delete or deactivate", () => {
  it("deletes an unused worker with their absences", async () => {
    const id = await listes.enregistrerOuvrier(base, null, { nom: "A", metierId: SOUDEUR, secondaires: [2, SOUDEUR] });
    await listes.ajouterIndisponibilite(base, { ouvrierId: id, machineId: null, debut: "2027-01-12", fin: "2027-01-12", motif: "" });
    expect((await base.ouvrierMetier.findMany()).map((m) => m.metierId)).toEqual([2]); // the main métier is not repeated
    await listes.supprimerOuvrier(base, id);
    expect(await base.ouvrier.count()).toBe(0);
    expect(await base.indisponibilite.count()).toBe(0);
  });
  it("refuses to delete what is used", async () => {
    const machine = await listes.enregistrerMachine(base, null, "Rouleuse");
    await modele(op(10, [], { machineId: machine }));
    await expect(listes.supprimerMachine(base, machine)).rejects.toThrow("Désactivez-la");
    await expect(listes.supprimerMetier(base, SOUDEUR)).rejects.toThrow("Désactivez-le");
    await listes.enregistrerOuvrier(base, null, { nom: "A", metierId: 2, secondaires: [4] });
    await expect(listes.supprimerMetier(base, 4)).rejects.toThrow("Désactivez-le");
  });
  it("does not make a métier 'sans ouvrier' while a worker has it, even as a second one", async () => {
    await listes.enregistrerOuvrier(base, null, { nom: "A", metierId: SOUDEUR, secondaires: [2] });
    await expect(listes.enregistrerMetier(base, 2, { nom: "Chaudronnier", necessiteOuvrier: false })).rejects.toThrow("Des ouvriers ont ce métier");
  });
  it("refuses a worker whose main métier needs no worker", async () => {
    await expect(listes.enregistrerOuvrier(base, null, { nom: "A", metierId: 9, secondaires: [] })).rejects.toThrow("métier");
  });
});

describe("model operations", () => {
  it("keeps the order, puts a new operation after its piece, and moves without renumbering", async () => {
    const id = await modele(op(10), op(20, [], { piece: "Tubes" }), op(30, [10]));
    expect(await resume(id)).toEqual(["10:Tôles:", "30:Tôles:10", "20:Tubes:"]);
    const trente = (await lignes(id))[1]!;
    await modeles.deplacerOperation(base, trente.id, "bas");
    expect((await lignes(id)).map((o) => o.numero)).toEqual([10, 20, 30]);
    await modeles.deplacerOperation(base, trente.id, "bas"); // already last
    expect((await lignes(id)).map((o) => o.numero)).toEqual([10, 20, 30]);
  });
  it("moves an operation by drag and drop, down as well as up", async () => {
    const id = await modele(op(10), op(20), op(30), op(40));
    const idDe = async (n: number) => (await lignes(id)).find((o) => o.numero === n)!.id;
    const ordre = async () => (await lignes(id)).map((o) => o.numero);
    await modeles.placerOperation(base, await idDe(10), await idDe(30));
    expect(await ordre()).toEqual([20, 30, 10, 40]);
    await modeles.placerOperation(base, await idDe(40), await idDe(20));
    expect(await ordre()).toEqual([40, 20, 30, 10]);
  });
  it("rewrites only the rows that change, because the hosted database is far", async () => {
    const id = await modele(op(10), op(20), op(30), op(40));
    const versions = async () =>
      new Map((await base.$queryRaw<{ numero: number; v: string }[]>`SELECT "numero", xmin::text AS v FROM "ModeleOperation"`).map((l) => [l.numero, l.v]));
    const changees = async (action: () => Promise<unknown>) => {
      const avant = await versions();
      await action();
      return [...(await versions())].filter(([n, v]) => avant.has(n) && avant.get(n) !== v).map(([n]) => n).sort((a, b) => a - b);
    };
    const vingt = (await lignes(id))[1]!.id;
    expect(await changees(() => modeles.deplacerOperation(base, vingt, "bas"))).toEqual([20, 30]);
    expect(await changees(() => modeles.enregistrerOperation(base, id, null, op(50, [], { piece: "Fond" })))).toEqual([]);
  });
  it("refuses a loop and keeps the model unchanged", async () => {
    const id = await modele(op(10), op(20, [10]));
    const dix = (await lignes(id))[0]!;
    await expect(modeles.enregistrerOperation(base, id, dix.id, op(10, [20], { piece: "Autre" }))).rejects.toThrow(
      "Dépendance circulaire : l'opération 10 attend l'opération 20, l'opération 20 attend l'opération 10.",
    );
    expect(await resume(id)).toEqual(["10:Tôles:", "20:Tôles:10"]);
    expect(await base.modelePiece.count()).toBe(1);
  });
  it("refuses a number used twice and an unknown dependency", async () => {
    const id = await modele(op(10));
    await expect(modeles.enregistrerOperation(base, id, null, op(10))).rejects.toThrow("numéro 10");
    await expect(modeles.enregistrerOperation(base, id, null, op(20, [99]))).rejects.toThrow("opération 99");
  });
  it("follows a new number in the dependencies and removes empty groups", async () => {
    const id = await modele(op(10), op(20, [10]));
    const dix = (await lignes(id))[0]!;
    await modeles.enregistrerOperation(base, id, dix.id, op(15, [], { ensemble: "Foyer", piece: "Fond" }));
    await modeles.enregistrerOperation(base, id, (await lignes(id))[1]!.id, op(20, [15], { ensemble: "Foyer", piece: "Fond" }));
    expect(await resume(id)).toEqual(["15:Fond:", "20:Fond:15"]);
    expect((await base.modeleEnsemble.findMany()).map((e) => e.nom)).toEqual(["Foyer"]);
  });
  it("names the operations that waited for a deleted one", async () => {
    const id = await modele(op(10), op(20, [10]));
    await modeles.supprimerOperation(base, (await lignes(id))[0]!.id);
    expect(await resume(id)).toEqual(["20:Tôles:"]);
  });
});

describe("models", () => {
  it("copies everything, and the copy lives its own life", async () => {
    const id = await modele(op(10), op(20, [10]));
    await modeles.enregistrerCaracteristiques(base, id, [{ nom: "Type", valeur: "Vapeur" }]);
    const copie = await modeles.dupliquer(base, id);
    await modeles.supprimerOperation(base, (await lignes(copie))[0]!.id);
    expect(await resume(id)).toEqual(["10:Tôles:", "20:Tôles:10"]);
    const lue = (await modeles.lire(base, copie))!;
    expect(lue).toMatchObject({ nom: "Vapeur (copie)", caracteristiques: [{ nom: "Type", valeur: "Vapeur" }] });
    expect(await resume(copie)).toEqual(["20:Tôles:"]);
  });
  it("is deleted only when no project uses it", async () => {
    const id = await modele(op(10), op(20, [10]));
    await base.projet.create({ data: { numero: "P-1", modeleId: id, dateDebut: new Date("2027-01-04") } });
    await expect(modeles.supprimer(base, id)).rejects.toThrow("Désactivez-le");
    await base.projet.deleteMany();
    await modeles.supprimer(base, id);
    expect(await base.modele.count()).toBe(0);
  });
});

describe("example data", () => {
  const total = async () => [await base.ouvrier.count(), await base.machine.count(), await base.modele.count(), await base.modeleOperation.count()];

  it("loads once, the 45 operations and 466 h of the file, and can be removed", async () => {
    await exemple.charger(base);
    await exemple.charger(base);
    expect(await total()).toEqual([12, 4, 1, 45]);
    const { _sum } = await base.modeleOperation.aggregate({ _sum: { heuresPrevues: true } });
    expect(Number(_sum.heuresPrevues)).toBe(466);
    await exemple.supprimer(base);
    expect(await total()).toEqual([0, 0, 0, 0]);
  });
  it("is not loaded twice after its model is renamed", async () => {
    await exemple.charger(base);
    await modeles.renommer(base, (await base.modele.findFirstOrThrow()).id, "Ma chaudière");
    await exemple.charger(base);
    expect(await total()).toEqual([12, 4, 1, 45]);
  });
  it("does not take over a worker of the same name", async () => {
    await listes.enregistrerOuvrier(base, null, { nom: "Soudeur 1", metierId: SOUDEUR, secondaires: [] });
    await expect(exemple.charger(base)).rejects.toThrow("Soudeur 1");
    expect(await total()).toEqual([1, 0, 0, 0]);
  });
  it("is not removed while real data uses it", async () => {
    await exemple.charger(base);
    const machine = (await base.machine.findFirstOrThrow({ where: { nom: "Rouleuse" } })).id;
    await modele(op(10, [], { machineId: machine }));
    await expect(exemple.supprimer(base)).rejects.toThrow("Rouleuse");
    expect((await total())[0]).toBe(12);
  });
});

describe("learning from real times", () => {
  it("averages delivered projects only, and updates the standard time on request", async () => {
    await exemple.charger(base);
    const modele = await base.modele.findFirstOrThrow({ where: { exemple: true } });
    const trente = async () => (await modeles.lire(base, modele.id))!.operations.find((o) => o.numero === 30)!;
    expect((await trente()).reel).toBeNull(); // the project is not delivered yet

    await base.projet.updateMany({ data: { statut: "LIVRE" } });
    expect((await trente()).reel).toEqual({ heures: 9, projets: 1 });
    expect((await trente()).heuresPrevues).toBe(8); // never by itself

    await modeles.actualiserTemps(base, (await trente()).id);
    expect((await trente()).heuresPrevues).toBe(9);
    expect(Number((await base.operation.findFirstOrThrow({ where: { numero: 30 } })).heuresPrevues)).toBe(8);
    const jamaisFaite = (await modeles.lire(base, modele.id))!.operations.find((o) => o.numero === 450)!;
    await expect(modeles.actualiserTemps(base, jamaisFaite.id)).rejects.toThrow("Aucun temps réel");
  });
});
