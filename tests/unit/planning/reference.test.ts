import { describe, expect, it } from "vitest";
import { planifier } from "@/lib/planning/moteur";
import type { DonneesPlanning } from "@/lib/planning/types";
import attendu from "../../fixtures/attendu-test-b.json";
import { donneesExemple, leProjet, lOperation, projetExemple } from "./aides";

// Section 9 of the specification. Never change an expected value to make a test pass.

const fin = (donnees: DonneesPlanning, id = 1) => {
  const { heureFin, fin: jour } = leProjet(planifier(donnees), id);
  return [heureFin, jour];
};

type Options = Parameters<typeof donneesExemple>[1];
const seul = (options?: Options) => donneesExemple([projetExemple({ suivi: false })], options);
const suivi = (options?: Options) =>
  donneesExemple([projetExemple({ suivi: true })], { aujourdhui: "2027-01-11", dernierJourValide: "2027-01-08", ...options });

describe("expected results of the specification", () => {
  it("A. project alone", () => expect(fin(seul())).toEqual([261, "2027-02-17"]));
  it("B. tracking from the file", () => expect(fin(suivi())).toEqual([270, "2027-02-18"]));
  it("C. Soudeur 1 absent on 12/01", () =>
    expect(fin(suivi({ absences: { "Soudeur 1": [{ debut: "2027-01-12", fin: "2027-01-12" }] } }))).toEqual([278, "2027-02-19"]));
  it("D. Soudeur 2 absent on 11/01", () =>
    expect(fin(suivi({ absences: { "Soudeur 2": [{ debut: "2027-01-11", fin: "2027-01-11" }] } }))).toEqual([270, "2027-02-18"]));
  it("E. Soudeur 2 absent from 11 to 13/01", () =>
    expect(fin(suivi({ absences: { "Soudeur 2": [{ debut: "2027-01-11", fin: "2027-01-13" }] } }))).toEqual([273, "2027-02-19"]));
  it("F. workshop closed on 20/01", () => expect(fin(suivi({ joursFermes: ["2027-01-20"] }))).toEqual([270, "2027-02-19"]));
  it("G. as A, Soudeur 1 on leave on 12 and 13/01", () =>
    expect(fin(seul({ absences: { "Soudeur 1": [{ debut: "2027-01-12", fin: "2027-01-13" }] } }))).toEqual([277, "2027-02-19"]));
  it("H. two identical projects, the second one urgent", () => {
    const donnees = donneesExemple([projetExemple({ suivi: false }), projetExemple({ suivi: false, id: 2, numero: "P-2027-002", priorite: "URGENTE" })]);
    expect(fin(donnees, 1)).toEqual([328, "2027-03-01"]);
    expect(fin(donnees, 2)).toEqual([295, "2027-02-23"]);
  });
  it("I. as H, the urgent project starts on 11/01", () => {
    const urgent = projetExemple({ suivi: false, id: 2, numero: "P-2027-002", priorite: "URGENTE", dateDebut: "2027-01-11" });
    const donnees = donneesExemple([projetExemple({ suivi: false }), urgent]);
    expect(fin(donnees, 1)).toEqual([299, "2027-02-24"]);
    expect(fin(donnees, 2)).toEqual([332, "2027-03-02"]);
  });
});

describe("test B, operation by operation", () => {
  const planning = planifier(suivi());

  it("gives the hours, dates and margins of the file for the 26 unfinished operations", () => {
    expect(attendu.operations).toHaveLength(26);
    const calcule = attendu.operations.map(({ numero }) => {
      const { debut, fin, heureDebut, heureFin, marge } = lOperation(planning, numero);
      return { numero, debut, fin, heureDebut, heureFin, marge };
    });
    // The file gives the real start of operation 380 (hour 37). Its 7 remaining hours start at hour 40.
    const fichier = attendu.operations.map((o) => (o.numero === 380 ? { ...o, heureDebut: 40 } : o));
    expect(calcule).toEqual(fichier);
  });

  it("gives the margins of the specification", () => {
    const marges = Object.fromEntries(
      leProjet(planning)
        .operations.filter((o) => o.marge !== null && o.marge !== 0)
        .map((o) => [o.numero, o.marge]),
    );
    expect(marges).toEqual({ 150: 21, 190: 22, 200: 22, 210: 21, 380: 147 });
  });

  it("gives the hours per week of the Charge tab for the planned weeks", () => {
    const donnees = suivi();
    const { operations } = donnees.projets[0]!;
    const charge = (type: "ouvriers" | "machines", id: number) => {
      const semaines = Array<number>(10).fill(0);
      for (const o of operations) {
        const concernee = type === "ouvriers" ? o.ouvriers.some((x) => x.id === id) : o.machine?.id === id;
        if (!concernee) continue;
        for (const t of lOperation(planning, o.numero).troncons) {
          const semaine = Math.floor((Date.parse(t.jour) - Date.parse("2027-01-04")) / (7 * 86_400_000));
          semaines[semaine]! += t.fin - t.debut;
        }
      }
      return semaines.slice(1); // week 1 is made of real hours
    };
    const calcule = [
      ...donnees.ouvriers.map((o) => ({ nom: o.nom, semaines: charge("ouvriers", o.id) })),
      ...donnees.machines.map((m) => ({ nom: m.nom, semaines: charge("machines", m.id) })),
    ];
    expect(calcule).toEqual(attendu.charge.map((l) => ({ nom: l.nom, semaines: l.semaines.slice(1) })));
  });
});
