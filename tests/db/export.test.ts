import ExcelJS from "exceljs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { exportCharge, exportProjet } from "@/lib/gestion/export";
import * as exemple from "@/lib/gestion/exemple";
import * as projets from "@/lib/gestion/projets";
import { baseDeTest, vider } from "../base";
// The values Excel stored in docs/modele-export.xlsx (ExcelJS cannot open that file).
import modele from "../fixtures/valeurs-modele-export.json";

const base = baseDeTest();
afterAll(async () => base.$disconnect());

const AUJOURDHUI = "2027-01-11";
let projetId: number;
beforeEach(async () => {
  await vider(base);
  await exemple.charger(base);
  projetId = (await base.projet.findUniqueOrThrow({ where: { numero: "P-2027-001" } })).id;
});

/** Written to a file and read again, as Excel would. */
async function relire(classeur: ExcelJS.Workbook) {
  const lu = new ExcelJS.Workbook();
  await lu.xlsx.load((await classeur.xlsx.writeBuffer()) as ArrayBuffer);
  return lu;
}
const projet = async (id = projetId, jour = AUJOURDHUI) => relire((await exportProjet(base, id, jour))!.classeur);
const valeur = (feuille: ExcelJS.Worksheet, adresse: string | [number, number]): unknown => {
  const v = typeof adresse === "string" ? feuille.getCell(adresse).value : feuille.getCell(...adresse).value;
  if (v instanceof Date) return v.toISOString().replace("T00:00:00.000Z", "");
  return v ?? "";
};
/** A cell of the model, by row and column numbers from 1. */
const duModele = (onglet: "Projet" | "Opérations" | "Charge", rang: number, col: number): unknown => modele[onglet][rang - 1]![col - 1] ?? "";
const ligneDe = (f: ExcelJS.Worksheet, rang: number, colonnes: number) => Array.from({ length: colonnes }, (_, i) => valeur(f, [rang, i + 1]));
const colonne = (f: ExcelJS.Worksheet, entete: string, rang = 4) => ligneDe(f, rang, f.columnCount).indexOf(entete) + 1;
const toutes = (c: ExcelJS.Workbook) => c.worksheets.flatMap((f) => (f.getSheetValues() as unknown[]).flatMap((l) => (Array.isArray(l) ? l : [])));

describe("project export of the example", () => {
  it("has the tabs of the model, values only and whole dates", async () => {
    const c = await projet();
    expect(c.worksheets.map((f) => f.name)).toEqual(modele.onglets);
    for (const v of toutes(c)) {
      if (v && typeof v === "object" && !(v instanceof Date)) throw new Error(`Not a plain value: ${JSON.stringify(v)}`);
      if (v instanceof Date) expect(v.toISOString()).toMatch(/T00:00:00\.000Z$/);
    }
    for (const f of c.worksheets) {
      expect([f.name, f.pageSetup.orientation, f.pageSetup.fitToPage, f.pageSetup.fitToWidth, f.pageSetup.fitToHeight]).toEqual([f.name, "landscape", true, 1, f.name === "Projet" ? 1 : 0]);
      expect([f.name, f.views[0]?.state]).toEqual([f.name, "frozen"]);
    }
  });

  it("gives the results of the model", async () => {
    const f = (await projet()).getWorksheet("Projet")!;
    for (let rang = 5; rang <= 13; rang++) {
      const attendu = duModele("Projet", rang, 5);
      // Excel stores 15 digits only.
      expect([rang, valeur(f, `E${rang}`)]).toEqual([rang, typeof attendu === "number" ? expect.closeTo(attendu, 12) : attendu]);
    }
    for (const rang of [5, 6, 7, 9, 11, 12, 13]) expect([rang, valeur(f, `B${rang}`)]).toEqual([rang, duModele("Projet", rang, 2)]);
    for (let rang = 19; rang <= 24; rang++) expect(ligneDe(f, rang, 2)).toEqual([duModele("Projet", rang, 1), duModele("Projet", rang, 2)]);
  });

  it("gives the operations of the model, column by column", async () => {
    const f = (await projet()).getWorksheet("Opérations")!;
    const entetes = modele.Opérations[3]!;
    expect(ligneDe(f, 4, f.columnCount)).toEqual(entetes);
    const ecarts: string[] = [];
    for (let rang = 5; rang <= 49; rang++) {
      entetes.forEach((entete, i) => {
        const [obtenu, attendu] = [valeur(f, [rang, i + 1]), duModele("Opérations", rang, i + 1)];
        // The model leaves 0 h blank; the screen writes it.
        if (obtenu !== attendu && !(attendu === "" && obtenu === 0)) ecarts.push(`${valeur(f, [rang, 1])} ${entete} : ${obtenu} au lieu de ${attendu}`);
      });
    }
    expect(ecarts).toEqual([]);
  });

  it("gives the load of the model, week by week", async () => {
    const f = (await projet()).getWorksheet("Charge")!;
    expect(ligneDe(f, 5, 13)).toEqual(modele.Charge[4]);
    const lignes = (liste: unknown[][]) => Object.fromEntries(liste.map((l) => [l[0], l.slice(1).map((v) => v || 0)]));
    expect(lignes(Array.from({ length: 16 }, (_, i) => ligneDe(f, i + 6, 13)))).toEqual(lignes(modele.Charge.slice(5)));
  });

  it("draws the Gantt with a sign in each colored cell", async () => {
    const f = (await projet()).getWorksheet("Gantt")!;
    expect(ligneDe(f, 4, 6)).toEqual(["N°", "Opération", "Ensemble", "Ouvrier ou machine", "Statut", "Marge (h)"]);
    expect(valeur(f, "G4")).toBe("2027-01-04");
    expect([valeur(f, "G5"), f.getCell("G5").fill]).toMatchObject(["✓", { pattern: "solid", fgColor: { argb: "FF93C47D" } }]);
    expect(toutes(await projet())).not.toContain("Estimation");
  });

  it("adds columns for a fourth dependency and a third worker, and shows a blocked operation", async () => {
    const operation = (numero: number) => base.operation.findUniqueOrThrow({ where: { projetId_numero: { projetId, numero } } });
    const derniere = await operation(450);
    for (const numero of [10, 20, 30, 40]) {
      const id = (await operation(numero)).id;
      await base.operationDependance.upsert({ where: { operationId_dependDeId: { operationId: derniere.id, dependDeId: id } }, create: { operationId: derniere.id, dependDeId: id }, update: {} });
    }
    const ouvriers = await base.ouvrier.findMany({ take: 3, orderBy: { id: "asc" } });
    await base.operationOuvrier.deleteMany({ where: { operationId: derniere.id } });
    await base.operationOuvrier.createMany({ data: ouvriers.map((o, ordre) => ({ operationId: derniere.id, ouvrierId: o.id, ordre, affecteLe: new Date("2027-01-11") })) });
    await projets.bloquer(base, derniere.id, true);

    const c = await projet();
    const f = c.getWorksheet("Opérations")!;
    expect(colonne(f, "Après 4")).toBeGreaterThan(0);
    expect(colonne(f, "Ouvrier 3")).toBeGreaterThan(0);
    const rang = 49;
    expect([valeur(f, [rang, colonne(f, "Statut")]), valeur(f, [rang, colonne(f, "Fin")])]).toEqual(["Bloquée", "à confirmer"]);
    const gantt = c.getWorksheet("Gantt")!;
    expect(valeur(gantt, [rang, 7])).toBe("■");
    expect(valeur(c.getWorksheet("Projet")!, "E6")).toBe("à confirmer");
  });

  it("works for an empty project, a project not launched and an archived one", async () => {
    const vide = await projets.creer(base, { numero: "P-2027-009", client: "", numeroCommande: "", dateDebut: AUJOURDHUI, livraisonPromise: null, remarques: "", priorite: "NORMALE", modeleId: null }, AUJOURDHUI);
    const c = await projet(vide);
    expect(valeur(c.getWorksheet("Projet")!, "E6")).toBe("—");
    expect(c.getWorksheet("Gantt")!.columnCount).toBe(6);

    await base.operation.updateMany({ where: { projetId }, data: { statut: "TERMINEE", finReelle: new Date(AUJOURDHUI) } });
    await projets.livrer(base, projetId, AUJOURDHUI);
    await projets.archiver(base, projetId, true);
    const archive = (await projet()).getWorksheet("Charge")!;
    expect(valeur(archive, "A6")).not.toBe("");
  });
});

describe("readable and printable", () => {
  // Excel does not grow the rows of a file it did not write: the height must be in the file.
  it("gives every operation row a height that holds its longest text, and wraps only that text", async () => {
    await base.operation.updateMany({ where: { projetId, numero: 20 }, data: { nom: "Chanfreiner les bords ".repeat(5) } });
    const f = (await projet()).getWorksheet("Opérations")!;
    const nom = (rang: number) => f.getCell(rang, colonne(f, "Opération"));
    expect([f.getRow(5).height, !!nom(5).alignment?.wrapText]).toEqual([22, false]);
    expect(f.getRow(6).height).toBeGreaterThanOrEqual(39); // 110 characters: three lines
    expect(nom(6).alignment?.wrapText).toBe(true);
  });

  it("writes the Gantt months in French whatever the language of the computer", async () => {
    const f = (await projet()).getWorksheet("Gantt")!;
    expect(f.getCell("G3").numFmt).toBe("[$-40C]d mmm yyyy");
  });

  it("names the columns of the métier totals after métiers, without the colors of one worker", async () => {
    const c = await relire((await exportCharge(base, { depuis: "2027-01-04", periode: "semaine", date: AUJOURDHUI }, AUJOURDHUI)).classeur);
    const f = c.getWorksheet("Par métier")!;
    expect(ligneDe(f, 5, 3)).toEqual(["Métier", "Détail", "Total"]);
    expect((f as unknown as { conditionalFormattings: unknown[] }).conditionalFormattings).toEqual([]);
  });

  // With an absence rate the durations are divided by 0.95: the screens show at most two decimals.
  it("never writes more than two decimals, as the screens", async () => {
    await base.parametres.updateMany({ data: { tauxAbsence: 0.05 } });
    const classeurs = [await projet(), await relire((await exportCharge(base, { depuis: "2027-01-04", periode: "semaine", date: AUJOURDHUI }, AUJOURDHUI)).classeur)];
    let decimaux = 0;
    for (const c of classeurs) {
      for (const f of c.worksheets) {
        f.eachRow((ligne) =>
          ligne.eachCell((cellule) => {
            const v = cellule.value;
            if (typeof v !== "number" || cellule.numFmt === "0%") return;
            if (!Number.isInteger(v)) decimaux++;
            expect([f.name, cellule.address, v]).toEqual([f.name, cellule.address, Math.round(v * 100) / 100]);
          }),
        );
      }
    }
    expect(decimaux).toBeGreaterThan(0); // the rate did change something
  });
});

describe("global load report", () => {
  it("has the load of all projects and the Qui fait quoi list of the period", async () => {
    await base.jourFerme.create({ data: { date: new Date("2027-01-14"), motif: "Fête" } });
    const c = await relire((await exportCharge(base, { depuis: "2027-01-04", periode: "semaine", date: AUJOURDHUI }, AUJOURDHUI)).classeur);
    expect(c.worksheets.map((f) => f.name)).toEqual(["Charge", "Par métier", "Qui fait quoi"]);
    const charge = c.getWorksheet("Charge")!;
    expect(valeur(charge, "D4")).toBe("2027-01-04");
    const soudeur = Array.from({ length: 16 }, (_, i) => ligneDe(charge, i + 6, 4)).find((l) => l[0] === "Soudeur 1")!;
    expect(soudeur[3]).toBe(23);

    const liste = c.getWorksheet("Qui fait quoi")!;
    expect(ligneDe(liste, 4, 10)).toEqual(["Date", "Ouvrier", "Métier", "Projet", "N°", "Opération", "Heures", "Heures perdues", "Nature", "Remarque"]);
    const lignes = Array.from({ length: liste.rowCount - 4 }, (_, i) => ligneDe(liste, i + 5, 10));
    expect(lignes).toContainEqual(["2027-01-11", "Soudeur 1", "Soudeur", "P-2027-001", 60, "Souder le joint circulaire", 2, 0, "Prévu", ""]);
    expect(lignes).toContainEqual(["2027-01-14", "", "", "", "", "", "", "", "Atelier fermé", "Fête"]);
    expect(liste.autoFilter).toBeTruthy();
  });
});
