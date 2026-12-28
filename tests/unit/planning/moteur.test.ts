import { describe, expect, it } from "vitest";
import { planifier } from "@/lib/planning/moteur";
import { heuresRestantes } from "@/lib/planning/suivi";
import type { DonneesPlanning } from "@/lib/planning/types";
import { atelier, donneesExemple, heures, leProjet, lOperation, op, projet, projetExemple } from "./aides";

// 04/01/2027 is a Monday. Days of 8 hours: hour 8 = Tuesday morning, hour 40 = Monday 11/01.

const jour = (debut: string, fin = debut) => ({ debut, fin });

describe("order of work", () => {
  it("divides the time by the number of workers", () => {
    const p = planifier(atelier([projet(1, [op(10, 12, { ouvriers: ["Soudeur 1", "Soudeur 2"] })])]));
    expect(heures(p, 10)).toEqual([0, 6]);
  });
  it("keeps exact hours with three workers", () => {
    const trois = op(10, 8, { ouvriers: ["Soudeur 1", "Soudeur 2", "Soudeur 3"] });
    const p = planifier(atelier([projet(1, [trois, op(20, 16, { ouvriers: ["Soudeur 1", "Soudeur 2", "Soudeur 3"], attend: [10] })])]));
    expect(lOperation(p, 20).fin).toBe("2027-01-04"); // 8/3 + 16/3 = 8 h, not one second more
  });
  it("finishes the current operation, then takes the urgent project first", () => {
    const p = planifier(
      atelier([
        projet(1, [op(10, 10, { ouvriers: ["Soudeur 1"] }), op(20, 4, { ouvriers: ["Soudeur 1"] })]),
        projet(2, [op(10, 3, { ouvriers: ["Soudeur 1"] })], { priorite: "URGENTE", dateDebut: "2027-01-05" }),
      ]),
    );
    expect(heures(p, 10, 1)).toEqual([0, 10]);
    expect(heures(p, 10, 2)).toEqual([10, 13]);
    expect(heures(p, 20, 1)).toEqual([13, 17]);
  });
  it("does not keep a worker waiting for an urgent project", () => {
    const p = planifier(
      atelier([
        projet(1, [op(10, 12, { ouvriers: ["Soudeur 1"] })]),
        projet(2, [op(10, 5, { ouvriers: ["Chaudronnier 1"] }), op(20, 2, { ouvriers: ["Soudeur 1"], attend: [10] })], { priorite: "URGENTE" }),
      ]),
    );
    expect(heures(p, 10, 1)).toEqual([0, 12]);
    expect(heures(p, 20, 2)).toEqual([12, 14]);
  });
  it("starts only when all the workers and the machine are free together, and reserves nothing before", () => {
    const p = planifier(
      atelier([
        projet(1, [
          op(10, 4, { ouvriers: ["Soudeur 1"] }),
          op(20, 6, { ouvriers: ["Chaudronnier 1"], machine: "Rouleuse" }),
          op(30, 4, { ouvriers: ["Soudeur 1", "Soudeur 2"], machine: "Rouleuse" }),
          op(40, 5, { ouvriers: ["Soudeur 2"] }),
        ]),
      ]),
    );
    expect(heures(p, 40)).toEqual([0, 5]); // Soudeur 2 does not wait for operation 30
    expect(heures(p, 30)).toEqual([6, 8]);
  });
  it("uses the order: priority, promised delivery, creation, operation order", () => {
    const s = (numero: number, ordre = numero) => op(numero, 1, { ouvriers: ["Soudeur 1"], ordre });
    const p = planifier(
      atelier([
        projet(1, [s(10)]), // no promised date: after those that have one
        projet(2, [s(10)], { livraisonPromise: "2027-03-01" }),
        projet(3, [s(10, 2), s(20, 1)], { livraisonPromise: "2027-02-01" }),
        projet(4, [s(10)], { livraisonPromise: "2027-02-01" }),
        projet(5, [s(10)], { priorite: "HAUTE" }),
        projet(6, [s(10)], { priorite: "URGENTE", livraisonPromise: "2027-12-01" }),
      ]),
    );
    const ordre = p.projets
      .flatMap((pr) => pr.operations.map((o) => ({ nom: `${pr.projetId}/${o.numero}`, debut: o.heureDebut! })))
      .sort((a, b) => a.debut - b.debut)
      .map((o) => o.nom);
    expect(ordre).toEqual(["6/10", "5/10", "3/20", "3/10", "4/10", "2/10", "1/10"]);
  });
  it("gives an operation in progress its worker before anything else, even an urgent project", () => {
    const p = planifier(
      atelier([
        projet(1, [op(10, 5, { ouvriers: ["Soudeur 1"], statut: "EN_COURS", debutReel: "2027-01-08" })]),
        projet(2, [op(10, 3, { ouvriers: ["Soudeur 1"] })], { priorite: "URGENTE" }),
      ], { aujourdhui: "2027-01-11", dernierJourValide: "2027-01-08" }),
    );
    expect(heures(p, 10, 1)).toEqual([40, 45]);
    expect(heures(p, 10, 2)).toEqual([45, 48]);
    expect(lOperation(p, 10, 1).debut).toBe("2027-01-08"); // its real start
  });
  it("orders two operations in progress that share a worker", () => {
    const enCours = { ouvriers: ["Soudeur 1" as const], statut: "EN_COURS" as const };
    const p = planifier(atelier([projet(1, [op(10, 5, enCours)]), projet(2, [op(10, 3, enCours)], { priorite: "URGENTE" })]));
    expect(heures(p, 10, 2)).toEqual([0, 3]);
    expect(heures(p, 10, 1)).toEqual([3, 8]);
  });
  it("keeps a worker for the operation in progress while it waits for the second worker", () => {
    const p = planifier(
      atelier(
        [
          projet(1, [op(10, 8, { ouvriers: ["Soudeur 1", "Soudeur 2"], statut: "EN_COURS" }), op(20, 40, { ouvriers: ["Soudeur 1"] })]),
          projet(2, [op(10, 10, { ouvriers: ["Soudeur 2"], statut: "EN_COURS" })], { priorite: "URGENTE" }),
        ],
        { aujourdhui: "2027-01-11", dernierJourValide: "2027-01-08" },
      ),
    );
    expect(heures(p, 10, 1)).toEqual([50, 54]);
    expect(heures(p, 20, 1)).toEqual([54, 94]);
    expect(lOperation(p, 20, 1).raisons).toMatchObject([{ type: "OUVRIER_OCCUPE", nom: "Soudeur 1", numero: 10 }]);
  });
  it("keeps the first worker, but not the new one, when an operation in progress receives a worker later", () => {
    const enCours = op(10, 8, { ouvriers: ["Soudeur 1", "Soudeur 2"], statut: "EN_COURS" });
    const p1 = projet(1, [enCours, op(20, 40, { ouvriers: ["Soudeur 1"] }), op(30, 4, { ouvriers: ["Soudeur 2"] })]);
    p1.operations[0]!.ouvriers[1]!.affecteLe = "2027-01-06";
    const p = planifier(atelier([p1], { aujourdhui: "2027-01-06" }));
    expect(heures(p, 30)).toEqual([0, 4]);
    expect(heures(p, 10)).toEqual([16, 20]);
    expect(heures(p, 20)).toEqual([20, 60]);
  });
  it("uses at once a worker added today to an operation in progress, when the past days are validated", () => {
    const enCours = op(10, 8, { ouvriers: ["Soudeur 1", "Soudeur 2"], statut: "EN_COURS" });
    const p1 = projet(1, [enCours]);
    p1.operations[0]!.ouvriers[1]!.affecteLe = "2027-01-11";
    const p = planifier(atelier([p1], { aujourdhui: "2027-01-11", dernierJourValide: "2027-01-08" }));
    expect(heures(p, 10)).toEqual([40, 44]);
  });
  it("passes through operations with no work left", () => {
    const p = planifier(
      atelier([projet(1, [op(10, 8, { ouvriers: ["Soudeur 1"] }), op(20, 0, { ouvriers: ["Soudeur 1"], attend: [10] }), op(30, 0, { attend: [20], necessiteOuvrier: false })])]),
    );
    expect(heures(p, 30)).toEqual([8, 8]);
    expect(leProjet(p).fin).toBe("2027-01-04"); // hour 8 is still Monday evening
  });
});

describe("absences, maintenance and closed days", () => {
  it("does not start while the worker is absent", () => {
    const p = planifier(atelier([projet(1, [op(10, 4, { ouvriers: ["Soudeur 1"] })])], { absences: { "Soudeur 1": [jour("2027-01-04", "2027-01-05")] } }));
    expect(heures(p, 10)).toEqual([16, 20]);
    expect(lOperation(p, 10).debut).toBe("2027-01-06");
  });
  it("pauses the operation, which keeps its worker and its machine", () => {
    const p = planifier(
      atelier(
        [projet(1, [op(10, 24, { ouvriers: ["Soudeur 1", "Soudeur 2"], machine: "Rouleuse" }), op(20, 2, { ouvriers: ["Soudeur 2"] }), op(30, 1, { ouvriers: ["Chaudronnier 1"], machine: "Rouleuse" })])],
        { absences: { "Soudeur 1": [jour("2027-01-05")] } },
      ),
    );
    expect(heures(p, 10)).toEqual([0, 20]); // 8 h on Monday, nothing on Tuesday, 4 h on Wednesday
    expect(lOperation(p, 10).troncons).toEqual([
      { jour: "2027-01-04", debut: 0, fin: 8 },
      { jour: "2027-01-06", debut: 0, fin: 4 },
    ]);
    expect(heures(p, 20)).toEqual([20, 22]);
    expect(heures(p, 30)).toEqual([20, 21]);
  });
  it("applies to machines too", () => {
    const p = planifier(atelier([projet(1, [op(10, 12, { machine: "Four", necessiteOuvrier: false })])], { absences: { Four: [jour("2027-01-05")] } }));
    expect(heures(p, 10)).toEqual([0, 20]);
  });
  it("keeps the machine of an operation in progress whose worker is absent this morning", () => {
    const p = planifier(
      atelier(
        [projet(1, [op(10, 4, { ouvriers: ["Soudeur 1"], machine: "Rouleuse", statut: "EN_COURS" }), op(20, 2, { ouvriers: ["Soudeur 2"], machine: "Rouleuse" })])],
        { absences: { "Soudeur 1": [jour("2027-01-04")] } },
      ),
    );
    expect(heures(p, 10)[1]).toBe(12);
    expect(heures(p, 20)).toEqual([12, 14]);
  });
  it("ignores an absence that falls only on a weekend", () => {
    const p = planifier(atelier([projet(1, [op(10, 48, { ouvriers: ["Soudeur 1"] })])], { absences: { "Soudeur 1": [jour("2027-01-09", "2027-01-10")] } }));
    expect(heures(p, 10)).toEqual([0, 48]);
  });
  it("starts on the first working day when the project starts on a weekend", () => {
    const p = planifier(atelier([projet(1, [op(10, 4, { ouvriers: ["Soudeur 1"] })], { dateDebut: "2027-01-09" })]));
    expect(lOperation(p, 10).debut).toBe("2027-01-11");
  });
});

describe("paused, blocked and finished", () => {
  it("lets a paused project finish its operation in progress and start nothing new", () => {
    const p = planifier(
      atelier([
        projet(1, [op(10, 5, { ouvriers: ["Soudeur 1"], statut: "EN_COURS" }), op(20, 3, { ouvriers: ["Soudeur 1"], attend: [10] }), op(30, 3, { ouvriers: ["Soudeur 2"] })], { statut: "EN_PAUSE", priorite: "URGENTE" }),
        projet(2, [op(10, 4, { ouvriers: ["Soudeur 1"] })]),
      ]),
    );
    expect(heures(p, 10, 1)).toEqual([0, 5]);
    expect(heures(p, 10, 2)).toEqual([5, 9]);
    for (const numero of [20, 30]) expect(lOperation(p, numero)).toMatchObject({ debut: null, fin: null, heureDebut: null, marge: null, troncons: [], raisons: [{ type: "PROJET_EN_PAUSE" }] });
    expect(leProjet(p)).toMatchObject({ aConfirmer: true, fin: null, heureFin: null });
    expect(leProjet(p, 2)).toMatchObject({ aConfirmer: false, fin: "2027-01-05" });
  });
  it("keeps a paused project 'à confirmer' even when all that is left is in progress", () => {
    const p = planifier(atelier([projet(1, [op(10, 5, { ouvriers: ["Soudeur 1"], statut: "EN_COURS" })], { statut: "EN_PAUSE" })]));
    expect(lOperation(p, 10)).toMatchObject({ fin: "2027-01-04", marge: null });
    expect(leProjet(p)).toMatchObject({ aConfirmer: true, fin: null });
  });
  it("does not plan a blocked operation nor those that depend on it, and frees its worker", () => {
    const p = planifier(
      atelier([
        projet(1, [
          op(10, 5, { ouvriers: ["Soudeur 1"], machine: "Rouleuse", statut: "BLOQUEE", debutReel: "2027-01-04" }),
          op(20, 3, { ouvriers: ["Soudeur 2"], attend: [10] }),
          op(30, 3, { ouvriers: ["Soudeur 2"], attend: [20] }),
          op(40, 6, { ouvriers: ["Soudeur 1"], machine: "Rouleuse" }),
        ]),
      ]),
    );
    expect(heures(p, 40)).toEqual([0, 6]);
    expect(lOperation(p, 10)).toMatchObject({ debut: "2027-01-04", fin: null, raisons: [{ type: "OPERATION_BLOQUEE" }] });
    expect(lOperation(p, 20)).toMatchObject({ debut: null, fin: null, raisons: [{ type: "ATTEND_OPERATION", numero: 10 }] });
    expect(lOperation(p, 30)).toMatchObject({ fin: null, raisons: [{ type: "ATTEND_OPERATION", numero: 20 }] });
    expect(leProjet(p)).toMatchObject({ aConfirmer: true, fin: null });
    expect(lOperation(p, 40).marge).toBeNull(); // no end date, so no margin
  });
  it("keeps the real dates of finished operations", () => {
    const p = planifier(
      atelier([projet(1, [op(10, 0, { ouvriers: ["Soudeur 1"], statut: "TERMINEE", debutReel: "2027-01-05", finReelle: "2027-01-07" }), op(20, 4, { ouvriers: ["Soudeur 1"], attend: [10] })])], {
        aujourdhui: "2027-01-11",
        dernierJourValide: "2027-01-08",
      }),
    );
    expect(lOperation(p, 10)).toMatchObject({ debut: "2027-01-05", fin: "2027-01-07", heureDebut: null, marge: null, troncons: [], raisons: [] });
    expect(heures(p, 20)).toEqual([40, 44]);
  });
  it("gives a project that is completely finished its real end", () => {
    const fini = op(10, 0, { statut: "TERMINEE", debutReel: "2027-01-05", finReelle: "2027-01-07" });
    for (const statut of ["EN_COURS", "EN_PAUSE", "LIVRE"] as const) {
      const p = planifier(atelier([projet(1, [fini], { statut })], { dernierJourValide: "2027-01-08", aujourdhui: "2027-01-11" }));
      expect(leProjet(p)).toMatchObject({ fin: "2027-01-07", heureFin: null, aConfirmer: false, provisoire: false });
    }
  });
  it("does not continue before the end of the day when the previous operation really finished", () => {
    const p = planifier(
      atelier([projet(1, [op(10, 0, { statut: "TERMINEE", debutReel: "2027-01-11", finReelle: "2027-01-12" }), op(20, 4, { ouvriers: ["Soudeur 1"], attend: [10] })])], {
        aujourdhui: "2027-01-12",
        dernierJourValide: "2027-01-08",
      }),
    );
    expect(lOperation(p, 20).debut).toBe("2027-01-13");
  });
  it("does not use the workers of a delivered project", () => {
    const p = planifier(atelier([projet(1, [op(10, 8, { ouvriers: ["Soudeur 1"] })], { statut: "LIVRE", priorite: "URGENTE" }), projet(2, [op(10, 4, { ouvriers: ["Soudeur 1"] })])]));
    expect(heures(p, 10, 2)).toEqual([0, 4]);
    expect(lOperation(p, 10, 1)).toMatchObject({ debut: null, fin: null });
  });
});

describe("operations without a worker", () => {
  it("plans a 'Non affectée' operation as if one worker were free, and says the date is not reliable", () => {
    const p = planifier(atelier([projet(1, [op(10, 5), op(20, 4, { ouvriers: ["Soudeur 1"], attend: [10] })])]));
    expect(heures(p, 10)).toEqual([0, 5]);
    expect(lOperation(p, 10).nonAffectee).toBe(true);
    expect(leProjet(p).nonFiable).toBe(true);
  });
  it("still warns when a machine is assigned, and reserves the machine", () => {
    const p = planifier(atelier([projet(1, [op(10, 5, { machine: "Rouleuse" }), op(20, 4, { ouvriers: ["Soudeur 1"], machine: "Rouleuse" })])]));
    expect(lOperation(p, 10).nonAffectee).toBe(true);
    expect(lOperation(p, 20).nonAffectee).toBe(false);
    expect(heures(p, 20)).toEqual([5, 9]);
  });
  it("does not warn for a métier that needs no worker", () => {
    const p = planifier(atelier([projet(1, [op(10, 8, { machine: "Four", necessiteOuvrier: false }), op(20, 8, { necessiteOuvrier: false, attend: [10] })])]));
    expect(leProjet(p)).toMatchObject({ nonFiable: false, heureFin: 16 });
  });
  it("stops warning once the operation is finished", () => {
    const p = planifier(atelier([projet(1, [op(10, 0, { statut: "TERMINEE", debutReel: "2027-01-04", finReelle: "2027-01-04" }), op(20, 1, { ouvriers: ["Soudeur 1"] })])]));
    expect(leProjet(p).nonFiable).toBe(false);
  });
});

describe("unplanned absence rate", () => {
  it("lengthens the remaining work by 1 / (1 - rate)", () => {
    const p = planifier(atelier([projet(1, [op(10, 9, { ouvriers: ["Soudeur 1"] })])], { tauxAbsence: 0.1 }));
    expect(heures(p, 10)).toEqual([0, 10]);
  });
  it("also lengthens a 'Non affectée' operation: a worker will do it", () => {
    const p = planifier(atelier([projet(1, [op(10, 9)])], { tauxAbsence: 0.1 }));
    expect(heures(p, 10)).toEqual([0, 10]);
  });
  it("does not lengthen work that needs no worker, such as heat treatment", () => {
    const p = planifier(atelier([projet(1, [op(10, 9, { machine: "Four", necessiteOuvrier: false }), op(20, 9, { necessiteOuvrier: false })])], { tauxAbsence: 0.1 }));
    expect(heures(p, 10)).toEqual([0, 9]);
    expect(heures(p, 20)).toEqual([0, 9]);
  });
});

describe("where the planning starts", () => {
  const s1 = { ouvriers: ["Soudeur 1" as const] };

  it("is the first working day after the last validated day", () => {
    const p = planifier(atelier([projet(1, [op(10, 4, s1)])], { aujourdhui: "2027-01-11", dernierJourValide: "2027-01-08" }));
    expect(p).toMatchObject({ origine: "2027-01-04", debutPlanification: "2027-01-11", joursAValider: [] });
    expect(lOperation(p, 10).debut).toBe("2027-01-11");
  });
  it("is the earliest start of the active projects when no day is validated", () => {
    const p = planifier(
      atelier([projet(1, [op(10, 4, s1)], { dateDebut: "2027-01-12" }), projet(2, [op(10, 4, s1)], { dateDebut: "2027-01-06" }), projet(3, [op(10, 4, s1)], { statut: "LIVRE" })], { aujourdhui: "2027-01-05" }),
    );
    expect(p).toMatchObject({ origine: "2027-01-06", debutPlanification: "2027-01-06", joursAValider: [] });
  });
  it("assumes that the past days not validated went as planned, and marks them", () => {
    const p = planifier(
      atelier([projet(1, [op(10, 8, s1), op(20, 8, { ...s1, attend: [10] }), op(30, 8, { ...s1, attend: [20] })])], { aujourdhui: "2027-01-13", dernierJourValide: "2027-01-08" }),
    );
    expect(p.joursAValider).toEqual(["2027-01-11", "2027-01-12"]);
    expect([10, 20, 30].map((n) => lOperation(p, n).aValider)).toEqual([true, true, false]);
    expect(leProjet(p)).toMatchObject({ provisoire: true, fin: "2027-01-13" });
  });
  it("is not provisional when nothing was planned on the days not validated", () => {
    const p = planifier(atelier([projet(1, [op(10, 8, s1)], { lanceLe: "2027-01-13" })], { aujourdhui: "2027-01-13", dernierJourValide: "2027-01-08" }));
    expect(leProjet(p)).toMatchObject({ provisoire: false, fin: "2027-01-13" });
  });
  it("asks to validate nothing when there is no active project", () => {
    expect(planifier(atelier([], { aujourdhui: "2027-01-13", dernierJourValide: "2027-01-08" })).joursAValider).toEqual([]);
  });
  it("never plans before the day of the launch, the creation or the assignment", () => {
    const retard = { aujourdhui: "2027-01-06" }; // nothing validated: the planning starts on 04/01
    const debut = (p: DonneesPlanning) => lOperation(planifier(p), 10).debut;
    expect(debut(atelier([projet(1, [op(10, 4, s1)], { lanceLe: "2027-01-06" })], retard))).toBe("2027-01-06");
    expect(debut(atelier([projet(1, [op(10, 4, { ...s1, creeeLe: "2027-01-06" })])], retard))).toBe("2027-01-06");
    expect(debut(atelier([projet(1, [op(10, 4, { ...s1, affecteLe: "2027-01-06" })])], retard))).toBe("2027-01-06");
    expect(debut(atelier([projet(1, [op(10, 4, { ...s1, machine: "Rouleuse", machineAffecteeLe: "2027-01-06" })])], retard))).toBe("2027-01-06");
  });
  it("recalculates what follows when a past day is corrected", () => {
    const fin = (travaillees: number) => {
      const p = projetExemple({ suivi: true });
      const o = p.operations.find((x) => x.numero === 380)!;
      o.heuresRestantes = heuresRestantes({ heuresPrevues: 10, heuresRestantes: null, heuresRestantesAu: null }, [{ date: "2027-01-08", heuresTravaillees: travaillees, heuresPerdues: 0, cause: null }]);
      const planning = planifier(donneesExemple([p], { aujourdhui: "2027-01-11", dernierJourValide: "2027-01-08" }));
      return heures(planning, 380)[1];
    };
    expect(fin(3)).toBe(47);
    expect(fin(1)).toBe(49);
  });
});

describe("'Planifié' projects", () => {
  const s1 = { ouvriers: ["Soudeur 1" as const] };
  const planifie = { statut: "PLANIFIE" as const, lanceLe: null, priorite: "URGENTE" as const };

  it("occupy nobody, and are estimated alongside the active projects but not each other", () => {
    const p = planifier(atelier([projet(1, [op(10, 4, s1), op(20, 4, s1)]), projet(2, [op(10, 6, s1)], planifie), projet(3, [op(10, 6, s1)], planifie)]));
    expect(heures(p, 10, 1)).toEqual([0, 4]);
    expect(heures(p, 20, 1)).toEqual([4, 8]);
    expect(heures(p, 10, 2)).toEqual([0, 6]);
    expect(heures(p, 10, 3)).toEqual([0, 6]);
    expect(p.projets.map((x) => x.estimation)).toEqual([false, true, true]);
  });
  it("are calculated as if launched today, but not before their start date", () => {
    const p = planifier(
      atelier([projet(1, [op(10, 40, { ouvriers: ["Soudeur 2"] })]), projet(2, [op(10, 6, s1)], planifie), projet(3, [op(10, 6, s1)], { ...planifie, dateDebut: "2027-01-08" })], { aujourdhui: "2027-01-06" }),
    );
    expect(lOperation(p, 10, 2).debut).toBe("2027-01-06");
    expect(lOperation(p, 10, 3).debut).toBe("2027-01-08");
  });
  it("are not pushed back by an active project that starts later", () => {
    const p = planifier(atelier([projet(1, [op(10, 4, s1)], { dateDebut: "2027-02-01" }), projet(2, [op(10, 6, s1)], planifie)]));
    expect(p.debutPlanification).toBe("2027-02-01");
    expect(lOperation(p, 10, 2).debut).toBe("2027-01-04");
    expect(lOperation(p, 10, 1).debut).toBe("2027-02-01");
  });
  it("can be estimated when there is no active project", () => {
    const p = planifier(atelier([projet(1, [op(10, 6, s1)], { ...planifie, dateDebut: "2026-12-01" })], { aujourdhui: "2027-01-09" }));
    expect(p).toMatchObject({ debutPlanification: "2027-01-11", joursAValider: [] });
    expect(leProjet(p)).toMatchObject({ estimation: true, provisoire: false, fin: "2027-01-11" });
  });
});

describe("margin", () => {
  it("follows the order of work on a worker, even into another project", () => {
    const p = planifier(
      atelier([
        projet(1, [op(10, 4, { ouvriers: ["Soudeur 1"] }), op(20, 20, { ouvriers: ["Chaudronnier 1"] })]),
        projet(2, [op(10, 4, { ouvriers: ["Soudeur 1"] })]),
      ]),
    );
    expect(lOperation(p, 10, 1).marge).toBe(0); // its own project could wait 16 h, but P-2 could not
  });
  it("follows the order of work on a machine", () => {
    const p = planifier(
      atelier([projet(1, [op(10, 4, { ouvriers: ["Soudeur 1"], machine: "Rouleuse" }), op(20, 4, { ouvriers: ["Soudeur 2"], machine: "Rouleuse" }), op(30, 10, { ouvriers: ["Chaudronnier 1"] })])]),
    );
    expect([10, 20, 30].map((n) => lOperation(p, n).marge)).toEqual([2, 2, 0]);
  });
  it("does not count the days when the worker is absent", () => {
    const operations = [op(10, 8, { ouvriers: ["Soudeur 1"] }), op(20, 16, { ouvriers: ["Chaudronnier 1"] })];
    expect(lOperation(planifier(atelier([projet(1, operations)])), 10).marge).toBe(8);
    const p = planifier(atelier([projet(1, operations)], { absences: { "Soudeur 1": [jour("2027-01-05")] } }));
    expect(lOperation(p, 10).marge).toBe(0);
  });
  it("goes backwards through the pause of the next operation", () => {
    const p = planifier(
      atelier([projet(1, [op(10, 2, { ouvriers: ["Chaudronnier 1"] }), op(20, 8, { ouvriers: ["Soudeur 1"], attend: [10] }), op(30, 24, { ouvriers: ["Soudeur 2"] })])], {
        absences: { "Soudeur 1": [jour("2027-01-05")] },
      }),
    );
    expect(heures(p, 20)).toEqual([2, 18]);
    expect(lOperation(p, 20).marge).toBe(6);
    expect(lOperation(p, 10).marge).toBe(14);
  });
});

describe("safety", () => {
  it("gives the same result whatever the order of the data", () => {
    const projets = () => [projetExemple({ suivi: true }), projetExemple({ suivi: false, id: 2, numero: "P-2027-002", priorite: "HAUTE" }), projetExemple({ suivi: false, id: 3, numero: "P-2027-003", statut: "PLANIFIE", lanceLe: null })];
    const options = { aujourdhui: "2027-01-12", dernierJourValide: "2027-01-08", tauxAbsence: 0.03 };
    const donnees = donneesExemple(projets(), options);
    const melange = donneesExemple(projets().reverse(), options);
    melange.ouvriers.reverse();
    melange.machines.reverse();
    for (const p of melange.projets) {
      p.operations.reverse();
      for (const o of p.operations) {
        o.ouvriers.reverse();
        o.dependances.reverse();
      }
    }
    expect(planifier(melange)).toEqual(planifier(donnees));
  });
  it("does not modify the data it receives", () => {
    const donnees = donneesExemple([projetExemple({ suivi: true })], { dernierJourValide: "2027-01-08" });
    const copie = structuredClone(donnees);
    planifier(donnees);
    expect(donnees).toEqual(copie);
  });
  it("refuses a circular dependency and names the operations", () => {
    expect(() => planifier(atelier([projet(1, [op(10, 1, { attend: [20] }), op(20, 1, { attend: [10] })])]))).toThrow("l'opération 10 attend l'opération 20");
  });
  it("refuses a dependency on an operation that is not in the project", () => {
    expect(() => planifier(atelier([projet(1, [op(10, 1, { attend: [99] })])]))).toThrow("outside its project");
  });
  it("refuses impossible settings", () => {
    const projets = [projet(1, [op(10, 1)])];
    expect(() => planifier(atelier(projets, { heuresParJour: 0 }))).toThrow("heures par jour");
    expect(() => planifier(atelier(projets, { tauxAbsence: 1 }))).toThrow("taux d'absence");
    expect(() => planifier(atelier(projets, { joursOuvres: [] }))).toThrow("jour ouvré");
  });
  it("accepts an empty workshop and an empty project", () => {
    expect(planifier(atelier([])).projets).toEqual([]);
    expect(leProjet(planifier(atelier([projet(1, [])])))).toMatchObject({ fin: null, aConfirmer: false, operations: [] });
  });
});
