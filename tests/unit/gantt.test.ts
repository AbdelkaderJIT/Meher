import { describe, expect, it } from "vitest";
import { COLONNES_MAX, grille, type LigneGantt } from "@/lib/gantt";
import { creerCalendrier } from "@/lib/planning/calendrier";

const calendrier = creerCalendrier({ joursOuvres: [1, 2, 3, 4, 5], joursFermes: ["2027-01-13"] });
const op = (id: number, autre: Partial<LigneGantt> = {}): LigneGantt => ({
  id,
  statut: "A_FAIRE",
  debutReel: null,
  finReelle: null,
  joursSaisis: [],
  troncons: [],
  marge: null,
  ...autre,
});

describe("Gantt grid", () => {
  it("has one column per working day, from the first work to the last", () => {
    const { jours } = grille([op(1, { troncons: ["2027-01-08"], marge: 0 }), op(2, { troncons: ["2027-01-14"], marge: 4 })], calendrier);
    expect(jours).toEqual(["2027-01-08", "2027-01-11", "2027-01-12", "2027-01-14"]);
  });

  it("colors finished work from the real dates, and planned work by its margin", () => {
    const { lignes } = grille(
      [
        op(1, { statut: "TERMINEE", debutReel: "2027-01-11", finReelle: "2027-01-12" }),
        op(2, { troncons: ["2027-01-12", "2027-01-15"], marge: 0 }),
        op(3, { troncons: ["2027-01-14"], marge: 3 }),
        op(4, { troncons: ["2027-01-14"] }),
      ],
      calendrier,
    );
    expect(lignes.map((l) => l.cases)).toEqual([
      ["FAIT", "FAIT", null, null],
      [null, "CRITIQUE", null, "CRITIQUE"], // the gap is an absence: no work that day
      [null, null, "MARGE", null],
      [null, null, "INCONNUE", null],
    ]);
  });

  it("shows the days already worked on an operation in progress", () => {
    const { jours, lignes } = grille([op(1, { statut: "EN_COURS", debutReel: "2027-01-08", joursSaisis: ["2027-01-08"], troncons: ["2027-01-11"], marge: 0 })], calendrier);
    expect(jours).toEqual(["2027-01-08", "2027-01-11"]);
    expect(lignes[0]!.cases).toEqual(["FAIT", "CRITIQUE"]);
  });

  it("stops after two years of columns, and says so", () => {
    const g = grille([op(1, { troncons: ["2027-01-11", "2099-06-01"], marge: 0 })], calendrier);
    expect([g.jours.length, g.jours[0], g.tronque]).toEqual([COLONNES_MAX, "2027-01-11", true]);
    expect(g.lignes[0]!.cases).toHaveLength(COLONNES_MAX);
    expect(grille([op(1, { troncons: ["2027-01-11"] })], calendrier).tronque).toBe(false);
  });

  it("is empty without any date", () => {
    expect(grille([op(1, { statut: "BLOQUEE" })], calendrier)).toEqual({ jours: [], lignes: [{ id: 1, cases: [] }], tronque: false });
  });
});
