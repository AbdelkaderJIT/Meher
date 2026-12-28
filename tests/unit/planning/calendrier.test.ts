import { describe, expect, it } from "vitest";
import { creerCalendrier } from "@/lib/planning/calendrier";

const semaine = { joursOuvres: [1, 2, 3, 4, 5], joursFermes: [] as string[] };

describe("calendar of the workshop", () => {
  it("skips weekends and closed days", () => {
    const c = creerCalendrier({ ...semaine, joursFermes: ["2027-01-11"] });
    expect(c.estOuvre("2027-01-08")).toBe(true);
    expect(c.estOuvre("2027-01-09")).toBe(false);
    expect(c.estOuvre("2027-01-11")).toBe(false);
    expect(c.premierOuvre("2027-01-08")).toBe("2027-01-08");
    expect(c.premierOuvre("2027-01-09")).toBe("2027-01-12");
    expect(c.suivant("2027-01-08")).toBe("2027-01-12");
  });
  it("follows the working days of the settings, Sunday included", () => {
    const c = creerCalendrier({ joursOuvres: [7], joursFermes: [] });
    expect(c.premierOuvre("2027-01-04")).toBe("2027-01-10");
  });
  it("numbers the working days from an origin, both ways", () => {
    const axe = creerCalendrier({ ...semaine, joursFermes: ["2027-01-20"] }).axe("2027-01-04");
    expect(axe.jour(0)).toBe("2027-01-04");
    expect(axe.jour(5)).toBe("2027-01-11");
    expect(axe.jour(12)).toBe("2027-01-21");
    expect(axe.index("2027-01-21")).toBe(12);
    expect(axe.index("2027-01-20")).toBe(12); // closed: the next working day
    expect(axe.index("2026-12-01")).toBe(0);
  });
  it("counts the working days between two days, like the Projet tab", () => {
    const c = creerCalendrier(semaine);
    expect(c.ecart("2027-02-17", "2027-02-18")).toBe(1); // Retard sur le plan de départ
    expect(c.ecart("2027-02-18", "2027-02-26")).toBe(6); // Marge avant la livraison
    expect(c.ecart("2027-02-18", "2027-02-17")).toBe(-1);
    expect(c.ecart("2027-02-18", "2027-02-18")).toBe(0);
  });
  it("sees one day of delay when a Saturday promise ends on Monday", () => {
    expect(creerCalendrier(semaine).ecart("2027-01-09", "2027-01-11")).toBe(1);
  });
  it("refuses settings without any working day instead of searching for ever", () => {
    expect(() => creerCalendrier({ joursOuvres: [], joursFermes: [] })).toThrow("jour ouvré");
    expect(() => creerCalendrier({ joursOuvres: [8], joursFermes: [] })).toThrow("jour ouvré");
  });
});
