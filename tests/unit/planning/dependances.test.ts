import { describe, expect, it } from "vitest";
import { messageBoucle, trouverBoucle } from "@/lib/planning/dependances";

const op = (numero: number, ...attend: number[]) => ({ id: numero + 1000, numero, dependances: attend.map((n) => n + 1000) });

describe("circular dependencies", () => {
  it("accepts a normal project, even with several paths to the same operation", () => {
    expect(trouverBoucle([op(10), op(20, 10), op(30, 10), op(40, 20, 30)])).toBeNull();
  });
  it("finds the operations of the loop, and only them", () => {
    const boucle = trouverBoucle([op(5), op(10, 5, 30), op(20, 10), op(30, 20), op(40, 30)]);
    expect(boucle).toEqual([10, 30, 20]);
    expect(messageBoucle(boucle!)).toBe(
      "Dépendance circulaire : l'opération 10 attend l'opération 30, l'opération 30 attend l'opération 20, l'opération 20 attend l'opération 10.",
    );
  });
  it("finds an operation that waits for itself", () => {
    expect(messageBoucle(trouverBoucle([op(10, 10)])!)).toBe("Dépendance circulaire : l'opération 10 attend l'opération 10.");
  });
});
