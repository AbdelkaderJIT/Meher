import { describe, expect, it } from "vitest";
import { heuresDisponibles, lundi, occupations, premiereSemaine, quiFaitQuoi, tableauCharge, type Activite, type OperationActivite } from "@/lib/charge";
import { creerCalendrier } from "@/lib/planning/calendrier";

const calendrier = creerCalendrier({ joursOuvres: [1, 2, 3, 4, 5], joursFermes: ["2027-01-13"] });
const op = (autre: Partial<OperationActivite> = {}): OperationActivite => ({
  operationId: 1,
  projetId: 1,
  numero: 10,
  nom: "Souder",
  metierId: 1,
  necessiteOuvrier: true,
  terminee: false,
  ouvriers: [],
  machineId: null,
  saisies: [],
  troncons: [],
  sansDate: 0,
  ...autre,
});
const saisie = (jour: string, ouvrierId: number | null, heuresTravaillees: number, heuresPerdues = 0, machineId: number | null = 7) => ({ jour, ouvrierId, machineId, heuresTravaillees, heuresPerdues });
const troncon = (jour: string, heures: number) => ({ jour, debut: 0, fin: heures });
const ouvrier = (id: number, autre: Partial<Activite["ouvriers"][number]> = {}) => ({ id, nom: `O${id}`, actif: true, metierId: 1, metier: "Soudeur", absences: [], ...autre });
const activite = (operations: OperationActivite[], autre: Partial<Activite> = {}): Activite => ({
  heuresParJour: 8,
  joursOuvres: [1, 2, 3, 4, 5],
  joursFermes: [],
  ouvriers: [ouvrier(1), ouvrier(2)],
  machines: [{ id: 7, nom: "Rouleuse", actif: true, absences: [] }],
  projets: [
    { id: 1, numero: "P-1", statut: "EN_COURS", archive: false },
    { id: 2, numero: "P-2", statut: "PLANIFIE", archive: false },
  ],
  operations,
  ...autre,
});

describe("who is busy when", () => {
  it("counts each worker of a team for the whole duration, and the machine once", () => {
    const { ouvriers, machines } = occupations([op({ ouvriers: [1, 2], machineId: 7, troncons: [troncon("2027-01-11", 4)] })]);
    expect(ouvriers.map((o) => [o.ouvrierId, o.heures, o.reel])).toEqual([[1, 4, false], [2, 4, false]]);
    expect(machines.map((m) => [m.machineId, m.heures])).toEqual([[7, 4]]);
  });

  it("on recorded days, counts lost hours and keeps the longest worker line for the machine", () => {
    const saisies = [saisie("2027-01-11", 1, 3), saisie("2027-01-11", 1, 1, 2), saisie("2027-01-11", 2, 4)];
    const { ouvriers, machines } = occupations([op({ ouvriers: [1, 2], machineId: 7, saisies })]);
    expect(ouvriers.map((o) => [o.ouvrierId, o.heures, o.perdues])).toEqual([[1, 6, 2], [2, 4, 0]]);
    expect(machines.map((m) => m.heures)).toEqual([6]);
  });

  it("names a week by its Monday, across the new year", () => {
    expect(["2026-12-28", "2027-01-01", "2027-01-03", "2027-01-04"].map(lundi)).toEqual(["2026-12-28", "2026-12-28", "2026-12-28", "2027-01-04"]);
  });

  it("gives the hours really available after closed days and leave", () => {
    const semaine = ["2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15", "2027-01-16", "2027-01-17"];
    expect(heuresDisponibles(calendrier, [], semaine, 8)).toBe(32);
    expect(heuresDisponibles(calendrier, [{ debut: "2027-01-14", fin: "2027-01-15", motif: "" }], semaine, 8)).toBe(16);
    expect(heuresDisponibles(calendrier, [{ debut: "2027-01-01", fin: "2027-01-31", motif: "" }], semaine, 8)).toBe(0);
  });
});

describe("load table", () => {
  const de = (t: ReturnType<typeof tableauCharge>, nom: string) => [...t.ouvriers, ...t.machines, ...t.metiers, ...t.nonAffectes].find((l) => l.nom === nom)!;

  it("sums by week and by the main métier of the workers", () => {
    const t = tableauCharge(activite([op({ ouvriers: [1], troncons: [troncon("2027-01-11", 8), troncon("2027-01-18", 2)] }), op({ operationId: 2, ouvriers: [2], troncons: [troncon("2027-01-12", 4)] })]), { depuis: "2027-01-11" });
    expect(t.semaines).toEqual(["2027-01-11", "2027-01-18"]);
    expect(de(t, "O1").semaines.map((s) => [s.heures, s.disponibles])).toEqual([[8, 40], [2, 40]]);
    expect(de(t, "Soudeur").semaines.map((s) => [s.heures, s.disponibles])).toEqual([[12, 80], [2, 80]]);
    expect(de(t, "O1").total).toBe(10);
  });

  it("shows apart the work nobody is assigned to, under the métier of the operation", () => {
    const t = tableauCharge(activite([op({ troncons: [troncon("2027-01-11", 6)] })], { metiers: [{ id: 1, nom: "Soudeur" }] }), { depuis: "2027-01-11" });
    expect(de(t, "Non affectée : Soudeur").total).toBe(6);
    expect(de(t, "O1").total).toBe(0);
  });

  it("leaves estimations out of all projects, but shows them for their project", () => {
    const a = activite([op({ projetId: 2, ouvriers: [1], troncons: [troncon("2027-01-11", 8)] })]);
    expect(tableauCharge(a, { depuis: "2027-01-11" }).ouvriers[0]!.total).toBe(0);
    const seul = tableauCharge(a, { depuis: "2027-01-11", projetId: 2 });
    expect([seul.ouvriers[0]!.total, seul.estimation]).toEqual([8, true]);
  });

  it("shows an inactive worker only with hours, and counts what has no date", () => {
    const ouvriers = [ouvrier(1), ouvrier(2, { actif: false }), ouvrier(3, { actif: false })];
    const t = tableauCharge(activite([op({ ouvriers: [2], troncons: [troncon("2027-01-11", 1)] }), op({ operationId: 2, sansDate: 5 })], { ouvriers }), { depuis: "2027-01-11" });
    expect(t.ouvriers.map((l) => l.nom)).toEqual(["O1", "O2"]);
    expect(t.sansDate).toBe(5);
  });
});

describe("a deactivated worker or machine", () => {
  it("gives no available hours, except in weeks already worked", () => {
    const a = activite(
      [op({ ouvriers: [2], machineId: 7, saisies: [saisie("2027-01-04", 1, 8)], troncons: [troncon("2027-01-18", 8)] })],
      { ouvriers: [ouvrier(1, { actif: false }), ouvrier(2)], machines: [{ id: 7, nom: "Rouleuse", actif: false, absences: [] }] },
    );
    const t = tableauCharge(a, { depuis: "2027-01-04" });
    const disponibles = (l: { semaines: { disponibles: number | null }[] }) => l.semaines.map((s) => s.disponibles);
    expect(disponibles(t.ouvriers[0]!)).toEqual([40, 0, 0]);
    expect(disponibles(t.machines[0]!)).toEqual([40, 0, 0]);
    // The métier only has the worker still there, plus the week the other one worked.
    expect(disponibles(t.metiers[0]!)).toEqual([80, 40, 40]);
  });
});

describe("a line with a remark and no hours", () => {
  it("is not work: no occupation, no week, no machine", () => {
    const a = activite([op({ ouvriers: [1], machineId: 7, saisies: [saisie("2027-01-04", 1, 0, 0), saisie("2027-01-05", null, 0, 0)] })]);
    expect(occupations(a.operations)).toEqual({ ouvriers: [], machines: [] });
    expect(premiereSemaine(a)).toBeNull();
  });
});

describe("Qui fait quoi", () => {
  it("lists for each worker and day the project, operation and hours, with leave and closed days", () => {
    const a = activite([op({ ouvriers: [1], saisies: [saisie("2027-01-12", 1, 6, 2)] })], {
      joursFermes: [{ date: "2027-01-13", motif: "Fête" }],
      ouvriers: [ouvrier(1), ouvrier(2, { absences: [{ debut: "2027-01-12", fin: "2027-01-12", motif: "Congé" }] })],
    });
    const q = quiFaitQuoi(a, { jours: ["2027-01-12", "2027-01-13"] });
    expect(q.jours).toEqual([{ date: "2027-01-12", ferme: null }, { date: "2027-01-13", ferme: "Fête" }]);
    expect(q.lignes[0]!.jours[0]!.travaux).toEqual([{ operationId: 1, projet: "P-1", numero: 10, nom: "Souder", heures: 8, perdues: 2, reel: true }]);
    expect(q.lignes[1]!.jours[0]!.absence).toBe("Congé");
  });
});
