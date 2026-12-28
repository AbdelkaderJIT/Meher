import { describe, expect, it } from "vitest";
import { proposer, repartir, type OperationPrevue } from "@/lib/journee";

const op = (autre: Partial<OperationPrevue> = {}): OperationPrevue => ({
  operationId: 1,
  ouvriers: [7],
  nonAffectee: false,
  reste: 20,
  duree: 8,
  finit: false,
  ...autre,
});

describe("what the day proposes", () => {
  it("splits hours between workers without losing a hundredth", () => {
    expect(repartir(10, 3)).toEqual([3.34, 3.33, 3.33]);
    expect(repartir(8, 2)).toEqual([4, 4]);
  });

  it("gives each worker the planned hours of the day", () => {
    expect(proposer(op({ ouvriers: [7, 8], duree: 8 }))).toEqual([
      { operationId: 1, ouvrierId: 7, prevu: 8, travaillees: 8 },
      { operationId: 1, ouvrierId: 8, prevu: 8, travaillees: 8 },
    ]);
  });

  it("records exactly what is left when the operation ends that day", () => {
    const lignes = proposer(op({ ouvriers: [7, 8, 9], reste: 10, duree: 10 / 3, finit: true }));
    expect(lignes.map((l) => l.travaillees)).toEqual([3.34, 3.33, 3.33]);
  });

  it("never records more than the work left, even with the margin of the absence rate", () => {
    // 2 h of work planned over 2.5 h because of a 20 % absence rate.
    expect(proposer(op({ reste: 2, duree: 2.5, finit: true }))[0]!.travaillees).toBe(2);
  });

  it("records nothing by itself for an operation nobody is assigned to", () => {
    expect(proposer(op({ ouvriers: [], nonAffectee: true }))).toEqual([{ operationId: 1, ouvrierId: null, prevu: 8, travaillees: 0 }]);
  });

  it("records an operation that needs no worker without a worker", () => {
    expect(proposer(op({ ouvriers: [], reste: 4, duree: 4, finit: true }))).toEqual([{ operationId: 1, ouvrierId: null, prevu: 4, travaillees: 4 }]);
  });
});
