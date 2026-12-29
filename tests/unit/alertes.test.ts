import { describe, expect, it } from "vitest";
import { alertes, type TypeAlerte } from "@/lib/alertes";
import { planifier } from "@/lib/planning/moteur";
import type { DonneesPlanning, ProjetAPlanifier } from "@/lib/planning/types";
import { atelier, lOperation, op, projet } from "./planning/aides";

// 04/01/2027 is a Monday. Days of 8 hours. Every operation asks for métier 1.

function calculer(
  projets: ProjetAPlanifier[],
  options: Parameters<typeof atelier>[1] = {},
  metiers: Record<number, number[]> = {},
  inactifs: { ouvriers?: number[]; machines?: number[] } = {},
) {
  const donnees: DonneesPlanning = atelier(projets, options);
  return alertes({
    donnees,
    planning: planifier(donnees),
    metiersOuvriers: new Map(donnees.ouvriers.map((o) => [o.id, metiers[o.id] ?? [1]])),
    metiersOperations: new Map(donnees.projets.flatMap((p) => p.operations.map((o) => [o.id, 1]))),
    inactifs: { ouvriers: new Set(inactifs.ouvriers), machines: new Set(inactifs.machines) },
  });
}
const de = (liste: ReturnType<typeof calculer>, type: TypeAlerte) => liste.filter((a) => a.type === type).map((a) => a.message);
const S1 = { ouvriers: ["Soudeur 1" as const] };

describe("the day an operation became ready", () => {
  const pretDepuis = (options: Parameters<typeof atelier>[1], ...projets: ProjetAPlanifier[]) =>
    lOperation(planifier(atelier(projets, options)), 20).pretDepuis;

  it("follows the dependencies, and is not moved forward by validated days", () => {
    const p = projet(1, [op(10, 24, S1), op(20, 4, { ouvriers: ["Soudeur 2"], attend: [10] }), op(30, 80, { ouvriers: ["Soudeur 2"], statut: "EN_COURS" })]);
    expect(pretDepuis({}, p)).toBe("2027-01-07"); // operation 10 ends on Wednesday evening
    const sansDependance = projet(1, [op(10, 80, { ...S1, statut: "EN_COURS" }), op(20, 4, S1)]);
    expect(pretDepuis({ aujourdhui: "2027-01-11", dernierJourValide: "2027-01-08" }, sansDependance)).toBe("2027-01-04");
  });
});

describe("alerts", () => {
  it("says when an assigned worker is absent on the planned dates", () => {
    const p = () => projet(1, [op(10, 24, S1)]);
    expect(de(calculer([p()], { absences: { "Soudeur 1": [{ debut: "2027-01-05", fin: "2027-01-05" }] } }), "INDISPONIBLE")).toEqual([
      "P-1 : Soudeur 1 est indisponible sur des dates prévues (opération 10).",
    ]);
    // A start delayed by the absence counts too.
    expect(de(calculer([p()], { absences: { "Soudeur 1": [{ debut: "2027-01-04", fin: "2027-01-04" }] } }), "INDISPONIBLE")).toHaveLength(1);
    expect(de(calculer([p()], { absences: { "Soudeur 1": [{ debut: "2027-02-01", fin: "2027-02-05" }] } }), "INDISPONIBLE")).toEqual([]);
  });

  it("says when a worker does not have the métier, main or secondary", () => {
    const p = () => projet(1, [op(10, 8, S1), op(20, 8, S1), op(30, 8, { ...S1, necessiteOuvrier: false })]);
    expect(de(calculer([p()], {}, { 1: [2] }), "METIER")).toEqual(["P-1 : Soudeur 1 n’a pas le métier demandé (opérations 10, 20)."]);
    expect(de(calculer([p()], {}, { 1: [2, 1] }), "METIER")).toEqual([]);
  });

  it("says when the work due by a date is more than the hours available until then, once per worker", () => {
    const du = (id: number, heures: number, date: string) => projet(id, [op(10, heures, S1)], { livraisonPromise: date });
    // Week of 04/01: 40 h available. 24 h then 24 h more for the following Monday (48 h available).
    expect(de(calculer([du(1, 24, "2027-01-08"), du(2, 24, "2027-01-08"), du(3, 8, "2027-01-11")]), "SURCHARGE")).toEqual([
      "Soudeur 1 est surchargé : 48 h à faire avant le 08/01/2027 (P-1, P-2), 40 h disponibles.",
    ]);
    expect(de(calculer([du(1, 24, "2027-01-08"), du(2, 16, "2027-01-08")]), "SURCHARGE")).toEqual([]);
    // Leave reduces the hours available; a team shares the work.
    expect(de(calculer([du(1, 40, "2027-01-08")], { absences: { "Soudeur 1": [{ debut: "2027-01-06", fin: "2027-01-06" }] } }), "SURCHARGE")).toHaveLength(1);
    const aDeux = projet(1, [op(10, 80, { ouvriers: ["Soudeur 1", "Soudeur 2"] })], { livraisonPromise: "2027-01-08" });
    expect(de(calculer([aDeux]), "SURCHARGE")).toEqual([]);
  });

  it("says when a project will be late, or is past its date without a forecast", () => {
    expect(de(calculer([projet(1, [op(10, 56, S1)], { livraisonPromise: "2027-01-08" })]), "RETARD")).toEqual([
      "P-1 : fin prévue le 12/01/2027, après la livraison promise le 08/01/2027 (2 jours ouvrés).",
    ]);
    const bloquee = projet(1, [op(10, 8, { ...S1, statut: "BLOQUEE" })], { livraisonPromise: "2027-01-08" });
    expect(de(calculer([bloquee], { aujourdhui: "2027-01-12" }), "RETARD")).toEqual(["P-1 : livraison promise le 08/01/2027 dépassée, date de fin à confirmer."]);
    expect(de(calculer([bloquee], { aujourdhui: "2027-01-05" }), "RETARD")).toEqual([]);
    expect(de(calculer([projet(1, [op(10, 40, S1)], { livraisonPromise: "2027-01-08" })]), "RETARD")).toEqual([]);
  });

  it("counts the operations without a worker, project by project", () => {
    const liste = calculer([projet(1, [op(10, 8), op(20, 8), op(30, 8, { necessiteOuvrier: false })]), projet(2, [op(10, 8, S1)])]);
    expect(de(liste, "SANS_OUVRIER")).toEqual(["P-1 : 2 opérations sans ouvrier. La date de fin n’est pas fiable."]);
  });

  it("says when a team waits more than 2 working days to be free together", () => {
    const equipe = (avant: number) => projet(1, [op(10, avant, S1), op(20, 4, { ouvriers: ["Soudeur 1", "Soudeur 2"] })]);
    expect(de(calculer([equipe(24)]), "EQUIPE")).toEqual(["P-1, opération 20 : ses 2 ouvriers ne sont pas libres en même temps, elle attend 3 jours ouvrés."]);
    expect(de(calculer([equipe(16)]), "EQUIPE")).toEqual([]);
    // Waiting for an earlier operation is normal.
    const apres = projet(1, [op(10, 40, S1), op(20, 4, { ouvriers: ["Soudeur 1", "Soudeur 2"], attend: [10] })]);
    expect(de(calculer([apres]), "EQUIPE")).toEqual([]);
  });

  it("counts the overload from today when past days are not validated", () => {
    // Nothing validated since 04/01; on 01/02 a new project asks 60 h in a 40 h week.
    const ancien = projet(1, [op(10, 40, S1)], { livraisonPromise: "2027-01-08" });
    const nouveau = projet(2, [op(10, 60, { ...S1, creeeLe: "2027-02-01", affecteLe: "2027-02-01" })], { livraisonPromise: "2027-02-05", lanceLe: "2027-02-01" });
    expect(de(calculer([ancien, nouveau], { aujourdhui: "2027-02-01" }), "SURCHARGE")).toEqual([
      "Soudeur 1 est surchargé : 60 h à faire avant le 05/02/2027 (P-2), 40 h disponibles.",
    ]);
    // Past days are assumed to have gone as planned: half of this is done.
    const long = projet(1, [op(10, 80, S1)], { livraisonPromise: "2027-01-15" });
    expect(de(calculer([long], { aujourdhui: "2027-01-11" }), "SURCHARGE")).toEqual([]);
  });

  it("does not warn about the past", () => {
    const absence = { "Soudeur 1": [{ debut: "2027-01-05", fin: "2027-01-05" }] };
    expect(de(calculer([projet(1, [op(10, 24, S1)])], { absences: absence, aujourdhui: "2027-01-12" }), "INDISPONIBLE")).toEqual([]);
    const equipe = projet(1, [op(10, 24, S1), op(20, 4, { ouvriers: ["Soudeur 1", "Soudeur 2"] })]);
    expect(de(calculer([equipe], { aujourdhui: "2027-01-20" }), "EQUIPE")).toEqual([]);
  });

  it("says when a deactivated worker or machine is still on work to do", () => {
    const p = () => projet(1, [op(10, 0, { ...S1, machine: "Four", statut: "TERMINEE" }), op(20, 8, S1), op(30, 8, { ...S1, machine: "Rouleuse" }), op(40, 8, { machine: "Rouleuse", necessiteOuvrier: false })]);
    expect(de(calculer([p()], {}, {}, { ouvriers: [1], machines: [1, 2] }), "INACTIF")).toEqual([
      "P-1 : Soudeur 1 est désactivé mais reste affecté (opérations 20, 30).",
      "P-1 : machine désactivée (Rouleuse), encore prévue (opérations 30, 40).",
    ]);
    expect(de(calculer([p()]), "INACTIF")).toEqual([]);
  });

  it("only speaks about launched projects", () => {
    const planifie = projet(1, [op(10, 80)], { statut: "PLANIFIE", livraisonPromise: "2027-01-08", lanceLe: null });
    expect(calculer([planifie])).toEqual([]);
  });
});
