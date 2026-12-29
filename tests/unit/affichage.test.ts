import { describe, expect, it } from "vitest";
import { etiquettesProjets, resumeDuJour, type Activite, type OperationActivite } from "@/lib/charge";
import { formatJourAbrege, formatJourCourt } from "@/lib/dates";

describe("dates as the design writes them", () => {
  it("writes the day and the month, without the year of today", () => {
    expect(formatJourCourt("2027-02-26", "2027-01-13")).toBe("26 février");
    expect(formatJourCourt("2027-02-01", "2027-01-13")).toBe("1er février");
  });
  it("adds the year when it is not this one", () => {
    expect(formatJourCourt("2028-01-04", "2027-01-13")).toBe("4 janvier 2028");
  });
  it("has a shorter form for column headings", () => {
    expect(formatJourAbrege("2027-01-11")).toBe("11 janv.");
    expect(formatJourAbrege("2027-02-01")).toBe("1er févr.");
  });
});

const op = (autre: Partial<OperationActivite>): OperationActivite => ({
  operationId: 1, projetId: 1, numero: 10, nom: "Souder", metierId: 1, necessiteOuvrier: true, terminee: false,
  ouvriers: [], machineId: null, saisies: [], troncons: [], sansDate: 0, ...autre,
});
const saisie = (jour: string, heuresPerdues: number) => ({ jour, ouvrierId: 1, machineId: null, heuresTravaillees: 0, heuresPerdues });
const ouvrier = (id: number, autre: Partial<Activite["ouvriers"][number]> = {}) => ({ id, nom: `O${id}`, actif: true, metierId: 1, metier: "Soudeur", absences: [], ...autre });

describe("the day in numbers", () => {
  const activite: Activite = {
    heuresParJour: 8,
    joursOuvres: [1, 2, 3, 4, 5],
    joursFermes: [],
    ouvriers: [ouvrier(1), ouvrier(2), ouvrier(3, { absences: [{ debut: "2027-01-13", fin: "2027-01-13", motif: "Congé" }] }), ouvrier(4, { actif: false })],
    machines: [],
    projets: [{ id: 1, numero: "P-1", statut: "EN_COURS", archive: false }],
    operations: [
      op({ ouvriers: [1], troncons: [{ jour: "2027-01-13", debut: 0, fin: 4 }] }),
      // Lost in December and in January: only January counts.
      op({ operationId: 2, saisies: [saisie("2026-12-31", 5), saisie("2027-01-04", 3), saisie("2027-01-05", 1.5)] }),
    ],
  };

  it("counts who works, who has nothing and who is absent, deactivated workers aside", () => {
    const r = resumeDuJour(activite, "2027-01-13");
    expect([r.auTravail, r.sansOperation, r.absents]).toEqual([1, 1, 1]);
  });
  it("adds the hours lost since the first of the month", () => {
    expect(resumeDuJour(activite, "2027-01-13").perdues).toBe(4.5);
  });
  it("counts nobody as without work on a day the workshop is closed", () => {
    const r = resumeDuJour(activite, "2027-01-16");
    expect([r.ouvert, r.auTravail, r.sansOperation]).toEqual([false, 0, 0]);
  });
});

describe("short project labels", () => {
  it("keeps the number after the last dash when no other project has it", () => {
    expect(etiquettesProjets(["P-2027-001", "P-2027-002", "ESSAI"])).toEqual(["001", "002", "ESSAI"]);
  });
  it("keeps the whole number when the short one would name two projects", () => {
    expect(etiquettesProjets(["P-2027-001", "P-2028-001"])).toEqual(["P-2027-001", "P-2028-001"]);
  });
});
