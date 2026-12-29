import { afterAll, beforeEach, describe, expect, it } from "vitest";
import * as exemple from "@/lib/gestion/exemple";
import * as journees from "@/lib/gestion/journee";
import { calculer } from "@/lib/gestion/planning";
import * as projets from "@/lib/gestion/projets";
import { commePrevu } from "@/lib/journee";
import { occupations } from "@/lib/charge";
import { lireAtelier } from "@/lib/gestion/charge";
import { bilanProjet } from "@/lib/planning/suivi";
import { baseDeTest, vider } from "../base";

const base = baseDeTest();
afterAll(async () => base.$disconnect());

const LUNDI = "2027-01-11";
const MARDI = "2027-01-12";
const LOIN = "2027-12-31"; // "today" late enough to validate any day

let projetId: number;
beforeEach(async () => {
  await vider(base);
  await exemple.charger(base);
  projetId = (await base.projet.findUniqueOrThrow({ where: { numero: "P-2027-001" } })).id;
});

const lire = (date: string, aujourdhui = LOIN) => journees.lire(base, date, aujourdhui);
const fin = async () => {
  const r = (await calculer(base, LOIN)).planning.projets.find((p) => p.projetId === projetId)!;
  return [r.heureFin, r.fin];
};
const bilan = async () => {
  const b = bilanProjet((await projets.lire(base, projetId))!.operations);
  return [b.heuresReelles, b.depassement, b.tempsPerdu];
};
const operation = async (numero: number) => base.operation.findUniqueOrThrow({ where: { projetId_numero: { projetId, numero } } });
const jourDe = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;
const etatDe = async (numero: number) => {
  const o = await operation(numero);
  return [o.statut, jourDe(o.debutReel), jourDe(o.finReelle)];
};
const ouvrier = async (nom: string) => (await base.ouvrier.findFirstOrThrow({ where: { nom } })).id;
const cause = async (nom: string) => (await base.causeTempsPerdu.findFirstOrThrow({ where: { nom } })).id;

type Saisie = journees.SaisieJournee;
/** The day as proposed, then changed by hand. */
async function saisie(date: string, modifier: (s: Saisie) => void = () => {}, aujourdhui = LOIN) {
  const s = commePrevu(await lire(date, aujourdhui));
  modifier(s);
  return s;
}
const valider = async (date: string, modifier?: (s: Saisie) => void) => journees.enregistrer(base, date, await saisie(date, modifier), LOIN);
const ligneDe = (s: Saisie, operationId: number, ouvrierId?: number | null) =>
  s.lignes.find((l) => l.operationId === operationId && (ouvrierId === undefined || l.ouvrierId === ouvrierId))!;
const reglage = (s: Saisie, operationId: number) => s.operations.find((o) => o.operationId === operationId)!;

describe("the day proposed", () => {
  it("lists for each worker the operation and hours of the plan", async () => {
    const j = await lire(LUNDI);
    expect([j.etat, j.prochain, j.joursAValider[0]]).toEqual(["A_VALIDER", LUNDI, LUNDI]);
    const [op50, op60] = [await operation(50), await operation(60)];
    const de = (id: number) => j.lignes.filter((l) => l.operationId === id).map((l) => [l.ouvrierId, l.prevu, l.travaillees]);
    expect(de(op50.id)).toEqual([[await ouvrier("Chaudronnier 1"), 6, 6]]);
    expect(de(op60.id)).toEqual([[await ouvrier("Soudeur 1"), 2, 2]]);
    expect(j.operations.find((o) => o.id === op50.id)?.terminee).toBe(true);
    expect(j.operations.find((o) => o.id === op60.id)?.terminee).toBe(false);
  });

  it("lists the days in order and does not offer the future", async () => {
    expect((await lire(MARDI)).etat).toBe("EN_ATTENTE");
    expect((await lire(MARDI, LUNDI)).etat).toBe("FUTUR");
    expect((await lire("2027-01-09")).etat).toBe("NON_OUVRE");
    await expect(journees.enregistrer(base, MARDI, { lignes: [], operations: [] }, LOIN)).rejects.toThrow("Validez d’abord le 11/01/2027.");
    await expect(journees.enregistrer(base, LUNDI, { lignes: [], operations: [] }, "2027-01-10")).rejects.toThrow("pas encore arrivé");
    await expect(journees.enregistrer(base, "2027-01-09", { lignes: [], operations: [] }, LOIN)).rejects.toThrow("pas un jour travaillé");
  });
});

describe("validating", () => {
  it("as planned changes no end date", async () => {
    await valider(LUNDI);
    expect(await fin()).toEqual([270, "2027-02-18"]);
    expect(jourDe((await base.jourValide.findFirstOrThrow({ orderBy: { date: "desc" } })).date)).toBe(LUNDI);
    expect(await etatDe(50)).toEqual(["TERMINEE", LUNDI, LUNDI]);
    expect(await etatDe(60)).toEqual(["EN_COURS", LUNDI, null]);
    expect((await lire(LUNDI)).etat).toBe("VALIDEE");
  });

  it("as planned every day ends the project on the planned date", { timeout: 300_000 }, async () => {
    let dernier = "";
    for (let tour = 0; tour < 60; tour++) {
      if (!(await base.operation.count({ where: { projetId, statut: { not: "TERMINEE" } } }))) break;
      dernier = (await lire(LUNDI)).prochain!;
      await valider(dernier);
      expect((await fin())[1], `after ${dernier}`).toBe("2027-02-18");
    }
    expect(dernier).toBe("2027-02-18");
    expect(await base.operation.count({ where: { projetId, statut: "TERMINEE" } })).toBe(45);
    expect(await bilan()).toEqual([468, 2, 8]);
    await projets.livrer(base, projetId, dernier);

    // A delivered project is not changed afterwards.
    const jour = await lire(dernier);
    expect(jour.lignes.every((l) => jour.operations.find((o) => o.id === l.operationId)?.verrouillee)).toBe(true);
    const avant = await base.saisie.count();
    await journees.enregistrer(base, dernier, { lignes: [], operations: [] }, LOIN);
    expect(await base.saisie.count()).toBe(avant);
    const op450 = await operation(450);
    await expect(
      journees.enregistrer(base, dernier, { lignes: [], operations: [{ operationId: op450.id, terminee: false, heuresRestantes: 1 }] }, LOIN),
    ).rejects.toThrow("livré");
  });

  it("as proposed is never refused when an absence rate is set", { timeout: 300_000 }, async () => {
    await base.parametres.update({ where: { id: 1 }, data: { tauxAbsence: 0.05 } });
    for (let tour = 0; tour < 60; tour++) {
      if (!(await base.operation.count({ where: { projetId, statut: { not: "TERMINEE" } } }))) break;
      await valider((await lire(LUNDI)).prochain!);
    }
    expect(await base.operation.count({ where: { projetId, statut: "TERMINEE" } })).toBe(45);
    expect((await bilan())[0]).toBe(468); // real work, without the margin of the rate
  });

  it("refuses worked hours without a worker when the métier needs one", async () => {
    const [op60, op290] = [await operation(60), await operation(290)];
    await expect(valider(LUNDI, (s) => (ligneDe(s, op60.id).ouvrierId = null))).rejects.toThrow("Opération 60 (P-2027-001) : indiquez qui a travaillé.");
    // Heat treatment needs nobody.
    await valider(LUNDI, (s) => s.lignes.push({ operationId: op290.id, ouvrierId: null, heuresTravaillees: 1, heuresPerdues: 0, causeId: null, remarque: "" }));
    expect((await operation(290)).statut).toBe("EN_COURS");
  });

  it("with lost hours only, does not start the operation and gives test C of the specification", async () => {
    await valider(LUNDI);
    const [op60, soudeur, maladie] = [await operation(60), await ouvrier("Soudeur 1"), await cause("Maladie")];
    await valider(MARDI, (s) => Object.assign(ligneDe(s, op60.id, soudeur), { heuresTravaillees: 0, heuresPerdues: 8, causeId: maladie }));
    expect(await fin()).toEqual([278, "2027-02-19"]);
    expect((await bilan())[2]).toBe(16);
  });

  it("leaves an operation not started when its only day is lost", async () => {
    const [op60, maladie] = [await operation(60), await cause("Maladie")];
    await valider(LUNDI, (s) => Object.assign(ligneDe(s, op60.id), { heuresTravaillees: 0, heuresPerdues: 2, causeId: maladie }));
    expect(await etatDe(60)).toEqual(["A_FAIRE", null, null]);
    await projets.bloquer(base, op60.id, true);
    await projets.bloquer(base, op60.id, false);
    expect(await etatDe(60)).toEqual(["A_FAIRE", null, null]);
  });

  it("asks a cause for lost hours, and refuses impossible hours", async () => {
    const op60 = await operation(60);
    await expect(valider(LUNDI, (s) => Object.assign(ligneDe(s, op60.id), { heuresPerdues: 2 }))).rejects.toThrow("cause");
    await expect(valider(LUNDI, (s) => Object.assign(ligneDe(s, op60.id), { heuresTravaillees: 25 }))).rejects.toThrow("24 heures");
    expect(await base.jourValide.count({ where: { date: new Date(`${LUNDI}T00:00:00Z`) } })).toBe(0);
  });

  it("asks for the remaining hours when they are used up and the operation is not finished", async () => {
    const op50 = await operation(50);
    await expect(valider(LUNDI, (s) => (reglage(s, op50.id).terminee = false))).rejects.toThrow("Opération 50 (P-2027-001) : les heures prévues sont épuisées.");
    await expect(
      valider(LUNDI, (s) => Object.assign(reglage(s, op50.id), { terminee: false, heuresRestantes: 0 })),
    ).rejects.toThrow("épuisées");
    await valider(LUNDI, (s) => Object.assign(reglage(s, op50.id), { terminee: false, heuresRestantes: 2 }));
    const o = await operation(50);
    expect([o.statut, Number(o.heuresRestantes), jourDe(o.heuresRestantesAu)]).toEqual(["EN_COURS", 2, LUNDI]);
  });

  it("shares a day between two workers", async () => {
    const op60 = await operation(60);
    // Peintre 1 has nothing to do before February: the shared operation does not wait.
    const [s1, s2] = [await ouvrier("Soudeur 1"), await ouvrier("Peintre 1")];
    await projets.affecterOuvriers(base, op60.id, [s1, s2], LUNDI);
    const lignes = (await lire(LUNDI)).lignes.filter((l) => l.operationId === op60.id);
    expect(lignes.map((l) => l.ouvrierId).sort()).toEqual([s1, s2].sort());
    await valider(LUNDI);
    expect(await base.saisie.count({ where: { operationId: op60.id } })).toBe(2);
  });

  it("accepts unplanned work on a blocked operation, which stays blocked", async () => {
    const op390 = await operation(390);
    await projets.bloquer(base, op390.id, true);
    const controleur = await ouvrier("Contrôleur 1");
    await valider(LUNDI, (s) => {
      s.lignes.push({ operationId: op390.id, ouvrierId: controleur, heuresTravaillees: 1, heuresPerdues: 0, causeId: null, remarque: "avance" });
      s.operations.push({ operationId: op390.id, terminee: false, heuresRestantes: null });
    });
    expect(await etatDe(390)).toEqual(["BLOQUEE", LUNDI, null]);
  });

  it("refuses a project that is not launched", async () => {
    const id = await projets.creer(
      base,
      { numero: "P-2027-010", client: "", numeroCommande: "", priorite: "NORMALE", dateDebut: LUNDI, livraisonPromise: null, remarques: "", modeleId: (await base.modele.findFirstOrThrow()).id },
      LUNDI,
    );
    const o = await base.operation.findFirstOrThrow({ where: { projetId: id } });
    await expect(
      valider(LUNDI, (s) => s.lignes.push({ operationId: o.id, ouvrierId: null, heuresTravaillees: 1, heuresPerdues: 0, causeId: null, remarque: "" })),
    ).rejects.toThrow("pas lancé");
  });
});

describe("a remark on a line without hours", () => {
  it("is kept, without starting the operation", async () => {
    const op60 = await operation(60);
    await valider(LUNDI, (s) => Object.assign(ligneDe(s, op60.id), { heuresTravaillees: 0, remarque: "Tôle pas arrivée" }));
    expect((await lire(LUNDI)).lignes.find((l) => l.operationId === op60.id)).toMatchObject({ travaillees: 0, perdues: 0, remarque: "Tôle pas arrivée" });
    expect(await etatDe(60)).toEqual(["A_FAIRE", null, null]);
  });
});

describe("correcting a validated day", () => {
  it("without any change, keeps everything", async () => {
    const etats = () => base.operation.findMany({ orderBy: { id: "asc" }, select: { statut: true, debutReel: true, finReelle: true, heuresRestantes: true } });
    const avant = [await etats(), await bilan(), await fin()];
    for (const jour of ["2027-01-08", "2027-01-07"]) await valider(jour);
    expect([await etats(), await bilan(), await fin()]).toEqual(avant);
    expect(await bilan()).toEqual([156, 2, 8]);
  });

  it("recalculates what follows", async () => {
    await valider(LUNDI);
    const [op60, maladie] = [await operation(60), await cause("Maladie")];
    await valider(LUNDI, (s) => Object.assign(ligneDe(s, op60.id), { heuresTravaillees: 0, heuresPerdues: 2, causeId: maladie }));
    expect(await etatDe(60)).toEqual(["A_FAIRE", null, null]);
    expect((await bilan())[2]).toBe(10);
    expect((await fin())[0]).toBe(272);
  });

  it("forgets the cause once no hour is lost", async () => {
    const [op60, maladie] = [await operation(60), await cause("Maladie")];
    await valider(LUNDI, (s) => Object.assign(ligneDe(s, op60.id), { heuresPerdues: 1, causeId: maladie }));
    await valider(LUNDI, (s) => (ligneDe(s, op60.id).heuresPerdues = 0));
    expect((await base.saisie.findFirstOrThrow({ where: { operationId: op60.id } })).causeId).toBeNull();
  });

  it("can reopen an operation finished that day", async () => {
    await valider(LUNDI);
    const op50 = await operation(50);
    await valider(LUNDI, (s) => Object.assign(reglage(s, op50.id), { terminee: false, heuresRestantes: 1 }));
    expect(await etatDe(50)).toEqual(["EN_COURS", LUNDI, null]);
  });

  it("keeps a remaining time typed on a later day", async () => {
    await valider(LUNDI);
    const op60 = await operation(60);
    await valider(MARDI, (s) => (reglage(s, op60.id).heuresRestantes = 30));
    expect((await lire(LUNDI)).operations.find((o) => o.id === op60.id)?.estimationPlusRecente).toBe(MARDI);
    await valider(LUNDI, (s) => (ligneDe(s, op60.id).heuresTravaillees = 1));
    const o = await operation(60);
    expect([Number(o.heuresRestantes), jourDe(o.heuresRestantesAu)]).toEqual([30, MARDI]);
  });

  it("does not finish an operation before hours recorded later", async () => {
    await valider(LUNDI);
    await valider(MARDI);
    const op60 = await operation(60);
    await expect(valider(LUNDI, (s) => (reglage(s, op60.id).terminee = true))).rejects.toThrow("après ce jour");
  });
});

describe("the machine of recorded hours", () => {
  /** Machine hours of one day, by machine id. */
  const machinesDu = async (date: string) => {
    const { activite } = await lireAtelier(base, LOIN);
    return occupations(activite.operations)
      .machines.filter((m) => m.jour === date)
      .map((m) => [m.machineId, m.heures])
      .sort();
  };
  /** An operation on a machine that has hours on Monday. */
  const surMachine = async () => {
    const ids = (await lire(LUNDI)).lignes.map((l) => l.operationId);
    return base.operation.findFirstOrThrow({ where: { id: { in: ids }, machineId: { not: null } }, orderBy: { id: "asc" } });
  };

  it("stays when the operation changes machine afterwards, even if the day is corrected", async () => {
    const o = await surMachine();
    await valider(LUNDI);
    const avant = await machinesDu(LUNDI);
    expect(avant.map((m) => m[0])).toContain(o.machineId);

    const autre = await base.machine.create({ data: { nom: "Machine de rechange" } });
    for (const machineId of [autre.id, null]) {
      await projets.affecterMachine(base, o.id, machineId, LOIN);
      expect(await machinesDu(LUNDI)).toEqual(avant);
      await valider(LUNDI);
      expect(await machinesDu(LUNDI)).toEqual(avant);
    }
  });

  it("cannot be deleted while hours are recorded on it", async () => {
    const o = await surMachine();
    await valider(LUNDI);
    await base.operation.updateMany({ where: { machineId: o.machineId }, data: { machineId: null } });
    await base.modeleOperation.updateMany({ where: { machineId: o.machineId }, data: { machineId: null } });
    await expect(base.machine.delete({ where: { id: o.machineId! } })).rejects.toMatchObject({ code: "P2003" });
  });
});

describe("removing the example after trying the tracking", () => {
  it("also removes the days validated on it", async () => {
    await valider(LUNDI);
    await valider(MARDI);
    await exemple.supprimerProjet(base);
    expect([await base.jourValide.count(), await base.saisie.count()]).toEqual([0, 0]);
  });

  it("keeps the days once a real project is launched", async () => {
    const id = await projets.creer(
      base,
      { numero: "P-2027-010", client: "", numeroCommande: "", priorite: "NORMALE", dateDebut: LUNDI, livraisonPromise: null, remarques: "", modeleId: (await base.modele.findFirstOrThrow()).id },
      LUNDI,
    );
    await projets.lancer(base, id, LUNDI);
    await valider(LUNDI);
    await exemple.supprimerProjet(base);
    expect((await base.jourValide.findMany()).map((j) => jourDe(j.date))).toEqual([LUNDI]);
  });
});
