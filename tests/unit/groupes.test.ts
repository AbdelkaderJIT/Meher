import { describe, expect, it } from "vitest";
import { regrouper, resumerCases, type Case } from "@/lib/gantt";

const op = (id: number, ensemble: string) => ({ id, ensemble });
const ids = (g: { membres: { id: number }[] }[]) => g.map((x) => x.membres.map((m) => m.id));

describe("operations grouped by part of the boiler", () => {
  const liste = [op(1, "Corps"), op(2, "Corps"), op(3, "Foyer"), op(4, "Corps")];

  it("gathers a whole part in the Gantt, in the order it first appears", () => {
    const groupes = regrouper(liste, (o) => o.ensemble);
    expect(groupes.map((g) => g.nom)).toEqual(["Corps", "Foyer"]);
    expect(ids(groupes)).toEqual([[1, 2, 4], [3]]);
  });
  it("keeps the order of the list when a part comes back later", () => {
    const groupes = regrouper(liste, (o) => o.ensemble, { consecutifs: true });
    expect(groupes.map((g) => g.nom)).toEqual(["Corps", "Foyer", "Corps"]);
    expect(ids(groupes)).toEqual([[1, 2], [3], [4]]);
    expect(new Set(groupes.map((g) => g.cle)).size).toBe(3);
  });
});

describe("the bar of a closed group", () => {
  const rangee = (...cases: Case[]) => cases;
  it("shows on each day the state that matters most", () => {
    expect(
      resumerCases([rangee("FAIT", "FAIT", "MARGE", "FAIT", null), rangee(null, "MARGE", "CRITIQUE", "INCONNUE", null)], 5),
    ).toEqual(["FAIT", "MARGE", "CRITIQUE", "INCONNUE", null]);
  });
});
