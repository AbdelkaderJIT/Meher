import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { quiFaitQuoi, tableauCharge } from "@/lib/charge";
import { lireAtelier } from "@/lib/gestion/charge";
import * as exemple from "@/lib/gestion/exemple";
import * as projets from "@/lib/gestion/projets";
import attendu from "../fixtures/attendu-test-b.json";
import { baseDeTest, vider } from "../base";

const base = baseDeTest();
afterAll(async () => base.$disconnect());

const LUNDI = "2027-01-04";
const AUJOURDHUI = "2027-01-13";

beforeEach(async () => {
  await vider(base);
  await exemple.charger(base);
});

const charge = async () => tableauCharge((await lireAtelier(base, AUJOURDHUI)).activite, { depuis: LUNDI });

describe("load of the example (test B)", () => {
  it("gives the whole expected table, from recorded then planned hours", async () => {
    const t = await charge();
    expect(t.semaines[0]).toBe(LUNDI);
    const calcule = attendu.charge.map(({ nom, semaines }) => {
      const ligne = [...t.ouvriers, ...t.machines].find((l) => l.nom === nom)!;
      return { nom, semaines: semaines.map((_, i) => ligne.semaines[i]?.heures ?? 0) };
    });
    expect(calcule).toEqual(attendu.charge);
  });

  it("keeps the past weeks of a delivered and archived project", async () => {
    const avant = (await charge()).ouvriers.map((l) => [l.nom, l.semaines[0]!.heures]);
    const { id } = await base.projet.findUniqueOrThrow({ where: { numero: "P-2027-001" } });
    await base.operation.updateMany({ where: { projetId: id }, data: { statut: "TERMINEE", finReelle: new Date("2027-01-12") } });
    await projets.livrer(base, id, AUJOURDHUI);
    await projets.archiver(base, id, true);
    expect((await charge()).ouvriers.map((l) => [l.nom, l.semaines[0]!.heures])).toEqual(avant);
  });

  it("gives the same totals in the load table and in Qui fait quoi", async () => {
    const { activite } = await lireAtelier(base, AUJOURDHUI);
    const t = tableauCharge(activite, { depuis: LUNDI });
    const jours = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-10"];
    for (const ligne of quiFaitQuoi(activite, { jours }).lignes.filter((l) => l.id)) {
      const total = ligne.jours.flatMap((j) => j.travaux).reduce((s, x) => s + x.heures, 0);
      expect([ligne.nom, total]).toEqual([ligne.nom, t.ouvriers.find((o) => o.id === ligne.id)!.semaines[0]!.heures]);
    }
  });
});

describe("dashboard and alerts of the example", () => {
  it("describes each project", async () => {
    const [p] = (await lireAtelier(base, AUJOURDHUI)).projets;
    expect(p).toMatchObject({ numero: "P-2027-001", statut: "EN_COURS", promise: "2027-02-26", retard: -6, nonFiable: false });
    expect(p!.resultat.fin).toBe("2027-02-18");
  });

  it("has no alert", async () => {
    expect((await lireAtelier(base, AUJOURDHUI)).alertes).toEqual([]);
  });
});
