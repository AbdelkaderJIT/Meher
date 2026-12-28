import { describe, expect, it } from "vitest";
import { planifier } from "@/lib/planning/moteur";
import { texteRaison } from "@/lib/planning/raisons";
import type { DonneesPlanning } from "@/lib/planning/types";
import { atelier, lOperation, op, projet } from "./aides";

const s1 = { ouvriers: ["Soudeur 1" as const] };
const textes = (donnees: DonneesPlanning, numero: number, projetId = 1) => lOperation(planifier(donnees), numero, projetId).raisons.map(texteRaison);

describe("why an operation starts at that time", () => {
  it("waits for the operation that finishes last", () => {
    const d = atelier([projet(1, [op(50, 2, s1), op(60, 4, { ouvriers: ["Soudeur 2"] }), op(70, 1, { ouvriers: ["Soudeur 3"], attend: [50, 60] })])]);
    expect(textes(d, 70)).toEqual(["Attend l'opération 60"]);
  });
  it("waits for an operation finished the evening before the planning", () => {
    const d = atelier([projet(1, [op(10, 0, { statut: "TERMINEE", debutReel: "2027-01-07", finReelle: "2027-01-08" }), op(20, 1, { ...s1, attend: [10] })])], { dernierJourValide: "2027-01-08", aujourdhui: "2027-01-11" });
    expect(textes(d, 20)).toEqual(["Attend l'opération 10"]);
  });
  it("has a worker busy on another project, or on the same one", () => {
    const d = atelier([projet(1, [op(10, 2, s1), op(20, 2, s1)]), projet(2, [op(10, 3, s1)], { priorite: "URGENTE" })]);
    expect(textes(d, 10)).toEqual(["Soudeur 1 est occupé sur P-2"]);
    expect(textes(d, 20)).toEqual(["Soudeur 1 est occupé sur l'opération 10"]);
  });
  it("has a machine busy or in maintenance", () => {
    const operations = [op(10, 2, { ...s1, machine: "Rouleuse" }), op(20, 2, { ouvriers: ["Soudeur 2"], machine: "Rouleuse" })];
    expect(textes(atelier([projet(1, operations)]), 20)).toEqual(["Machine occupée (Rouleuse)"]);
    expect(textes(atelier([projet(1, operations)], { absences: { Rouleuse: [{ debut: "2027-01-04", fin: "2027-01-04" }] } }), 10)).toEqual(["Machine indisponible (Rouleuse)"]);
  });
  it("has an absent worker", () => {
    const d = atelier([projet(1, [op(10, 2, s1)])], { absences: { "Soudeur 1": [{ debut: "2027-01-04", fin: "2027-01-04" }] } });
    expect(textes(d, 10)).toEqual(["Ouvrier absent (Soudeur 1)"]);
  });
  it("gives only what was still blocking just before the start", () => {
    const d = atelier([projet(1, [op(10, 2, s1), op(20, 5, { ouvriers: ["Soudeur 2"] }), op(30, 2, { ouvriers: ["Soudeur 1", "Soudeur 2"] })])]);
    expect(textes(d, 30)).toEqual(["Soudeur 2 est occupé sur l'opération 20"]);
  });
  it("has just started its project, or the planning", () => {
    expect(textes(atelier([projet(1, [op(10, 2, s1)])]), 10)).toEqual(["Début du projet le 04/01/2027"]);
    expect(textes(atelier([projet(1, [op(10, 2, s1)])], { dernierJourValide: "2027-01-05", aujourdhui: "2027-01-06" }), 10)).toEqual(["Rien à attendre"]);
  });
  it("could not be planned before its launch, creation or assignment", () => {
    const apres = { aujourdhui: "2027-01-06" };
    expect(textes(atelier([projet(1, [op(10, 2, s1)], { lanceLe: "2027-01-06" })], apres), 10)).toEqual(["Projet lancé le 06/01/2027"]);
    expect(textes(atelier([projet(1, [op(10, 2, { ...s1, creeeLe: "2027-01-06" })])], apres), 10)).toEqual(["Opération créée le 06/01/2027"]);
    expect(textes(atelier([projet(1, [op(10, 2, { ...s1, affecteLe: "2027-01-06" })])], apres), 10)).toEqual(["Soudeur 1 affecté à cette opération le 06/01/2027"]);
    expect(textes(atelier([projet(1, [op(10, 2, { ...s1, machine: "Four", machineAffecteeLe: "2027-01-06" })])], apres), 10)).toEqual(["Machine affectée le 06/01/2027 (Four)"]);
  });
  it("is in progress, blocked, or in a paused project", () => {
    const d = atelier([projet(1, [op(10, 2, { ...s1, statut: "EN_COURS" }), op(20, 2, { statut: "BLOQUEE" }), op(30, 2)], { statut: "EN_PAUSE" })]);
    expect(textes(d, 10)).toEqual(["Déjà en cours"]);
    expect(textes(d, 20)).toEqual(["Opération bloquée"]);
    expect(textes(d, 30)).toEqual(["Projet en pause"]);
  });
});
