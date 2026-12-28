import { describe, expect, it } from "vitest";
import { bilanProjet, heuresRestantes } from "@/lib/planning/suivi";
import exemple from "../../../donnees-exemple/chaudiere-vapeur-2t.json";

const saisie = (date: string, heuresTravaillees: number, heuresPerdues = 0, cause: string | null = null) => ({ date, heuresTravaillees, heuresPerdues, cause });

describe("remaining hours of an operation", () => {
  it("is the planned time minus the hours worked", () => {
    const op = { heuresPrevues: 10, heuresRestantes: null, heuresRestantesAu: null };
    expect(heuresRestantes(op, [])).toBe(10);
    expect(heuresRestantes(op, [saisie("2027-01-08", 3)])).toBe(7);
  });
  it("is not reduced by lost hours", () => {
    expect(heuresRestantes({ heuresPrevues: 10, heuresRestantes: null, heuresRestantesAu: null }, [saisie("2027-01-08", 3, 5, "Maladie")])).toBe(7);
  });
  it("never goes below zero", () => {
    expect(heuresRestantes({ heuresPrevues: 10, heuresRestantes: null, heuresRestantesAu: null }, [saisie("2027-01-08", 12)])).toBe(0);
  });
  it("starts from the hours typed for a day, and subtracts only the later entries", () => {
    const op = { heuresPrevues: 10, heuresRestantes: 6, heuresRestantesAu: "2027-01-08" };
    const saisies = [saisie("2027-01-07", 8), saisie("2027-01-08", 2), saisie("2027-01-11", 4)];
    expect(heuresRestantes(op, saisies)).toBe(2);
  });
  it("adds decimal hours without noise", () => {
    expect(heuresRestantes({ heuresPrevues: 1, heuresRestantes: null, heuresRestantesAu: null }, [saisie("2027-01-07", 0.1), saisie("2027-01-08", 0.2)])).toBe(0.7);
  });
});

describe("totals of a project", () => {
  it("gives the results of the example file (test B)", () => {
    const bilan = bilanProjet(
      exemple.operations.map((o) => ({
        statut: o.statut as "TERMINEE" | "A_FAIRE" | "EN_COURS",
        heuresPrevues: o.heuresPrevues,
        saisies: o.heuresReelles ? [saisie("2027-01-08", o.heuresReelles, o.heuresPerdues, o.cause)] : [],
      })),
    );
    expect(bilan).toMatchObject({ heuresPrevues: 466, heuresReelles: 156, depassement: 2, tempsPerdu: 8, tempsPerduParCause: { Maladie: 8 } });
    expect(bilan.avancement).toBeCloseTo(0.324034334763949, 12);
  });
  it("counts the overrun of finished operations only", () => {
    const bilan = bilanProjet([
      { statut: "EN_COURS", heuresPrevues: 5, saisies: [saisie("2027-01-08", 9)] },
      { statut: "TERMINEE", heuresPrevues: 5, saisies: [saisie("2027-01-08", 3), saisie("2027-01-11", 1)] },
    ]);
    expect(bilan.depassement).toBe(-1);
  });
  it("shows 0 progress for an empty project", () => {
    expect(bilanProjet([]).avancement).toBe(0);
  });
});
