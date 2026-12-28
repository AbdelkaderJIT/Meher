// Layout shared by the Excel reports, as in docs/modele-export.xlsx. Values only, never formulas.
import ExcelJS from "exceljs";
import { versBase, type Jour } from "@/lib/dates";

export const COULEURS = {
  entete: "FFF3F3F3",
  vert: "FFD9EAD3",
  bleu: "FFCFE2F3",
  rouge: "FFF4CCCC",
  orange: "FFFCE5CD",
  fait: "FF93C47D",
  critique: "FFF6B26B",
  marge: "FF6FA8DC",
  bloquee: "FFBFBFBF",
  blanc: "FFFFFFFF",
};
export const HEURES = "General";
export const HEURES_OU_TIRET = 'General;-General;"-"';

export type Valeur = string | number | Date | null;
export const jourExcel = (jour: Jour | null | undefined) => (jour ? versBase(jour) : null);

export const nouveauClasseur = () => new ExcelJS.Workbook();

export function ecrire(cellule: ExcelJS.Cell, valeur: Valeur, format?: string) {
  cellule.value = valeur;
  cellule.font = { name: "Arial", size: 10 };
  if (valeur instanceof Date) cellule.numFmt = format ?? "dd/mm/yyyy";
  else if (format) cellule.numFmt = format;
}

export function colorer(cellule: ExcelJS.Cell, couleur: string) {
  cellule.fill = { type: "pattern", pattern: "solid", fgColor: { argb: couleur } };
}

/** A tab with its title, printed landscape on the width of one page. */
export function feuille(classeur: ExcelJS.Workbook, nom: string, titre: string, note: string, largeurs: number[]) {
  const f = classeur.addWorksheet(nom, {
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
      // Without them ExcelJS writes a resolution that Excel cannot use.
      horizontalDpi: 600,
      verticalDpi: 600,
    },
  });
  largeurs.forEach((largeur, i) => (f.getColumn(i + 1).width = largeur));
  f.getRow(1).height = 26;
  f.getCell("A1").value = titre;
  f.getCell("A1").font = { name: "Arial", size: 14, bold: true };
  f.getCell("A2").value = note;
  f.getCell("A2").font = { name: "Arial", size: 10, color: { argb: "FF808080" } };
  return f;
}

export function entetes(f: ExcelJS.Worksheet, rang: number, textes: Valeur[]) {
  textes.forEach((texte, i) => {
    const cellule = f.getCell(rang, i + 1);
    ecrire(cellule, texte);
    cellule.font = { name: "Arial", size: 10, bold: true };
    cellule.alignment = { wrapText: true, vertical: "top" };
    colorer(cellule, COULEURS.entete);
  });
}

/** Header row, lines, frozen header, filter and repeated header when printed. */
export function tableau(f: ExcelJS.Worksheet, rang: number, titres: Valeur[], lignes: Valeur[][], formats: (string | undefined)[] = [], colonnesFigees = 0) {
  entetes(f, rang, titres);
  f.getRow(rang).height = 32; // two lines, also when the page is scaled down
  lignes.forEach((ligne, i) => ligne.forEach((valeur, j) => ecrire(f.getCell(rang + 1 + i, j + 1), valeur, formats[j])));
  f.views = [{ state: "frozen", ySplit: rang, xSplit: colonnesFigees }];
  f.autoFilter = { from: { row: rang, column: 1 }, to: { row: rang + Math.max(1, lignes.length), column: titres.length } };
  f.pageSetup.printTitlesRow = `${rang}:${rang}`;
}
