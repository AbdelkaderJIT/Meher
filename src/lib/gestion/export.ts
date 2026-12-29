// The two Excel reports. Every number comes from the same calculations as the screens.
// No "server-only": the database tests use it.
import type ExcelJS from "exceljs";
import type { PrismaClient } from "@/generated/prisma/client";
import { ajouterJours, lundi, premiereSemaine, quiFaitQuoi, tableauCharge, type Activite, type LigneCharge } from "@/lib/charge";
import { formatJour, type Jour } from "@/lib/dates";
import { COULEURS, HEURES, HEURES_OU_TIRET, colorer, ecrire, entetes, feuille, jourExcel, nouveauClasseur, tableau, type Valeur } from "@/lib/excel";
import { grille, type Case } from "@/lib/gantt";
import { PRIORITES, STATUTS_OPERATION, STATUTS_PROJET } from "@/lib/libelles";
import { periodeDe, type Periode } from "@/lib/periode";
import { bilanProjet } from "@/lib/planning/suivi";
import { lireAtelier } from "./charge";
import { calculsOperations } from "./lignes";
import { vueProjet, type VueProjet } from "./vue";

/** A project number is typed by hand: keep only what a file name accepts. */
const nomFichier = (nom: string, jour: Jour) => `${nom.replace(/[\\/:*?"<>|\x00-\x1f]/g, "-")} - ${jour}.xlsx`;

export async function exportProjet(base: PrismaClient, id: number, aujourdhui: Jour) {
  const vue = await vueProjet(base, id, aujourdhui);
  if (!vue) return null;
  const [{ activite }, causes, fermes] = await Promise.all([
    lireAtelier(base, aujourdhui),
    base.causeTempsPerdu.findMany({ orderBy: { ordre: "asc" } }),
    base.jourFerme.findMany({ orderBy: { date: "asc" } }),
  ]);
  const classeur = nouveauClasseur();
  ongletProjet(classeur, vue, causes, aujourdhui);
  const parId = await noms(base);
  ongletOperations(classeur, vue, parId);
  const depuis = premiereSemaine(activite, id) ?? lundi(aujourdhui);
  ongletCharge(classeur, activite, tableauCharge(activite, { depuis, projetId: id }));
  ongletGantt(classeur, vue, parId);
  ongletFermes(classeur, fermes);
  ongletModele(classeur, vue);
  return { nom: nomFichier(`Projet ${vue.projet.numero}`, aujourdhui), classeur };
}

async function noms(base: PrismaClient) {
  const [metiers, ouvriers, machines] = await Promise.all([base.metier.findMany(), base.ouvrier.findMany(), base.machine.findMany()]);
  const parId = (liste: { id: number; nom: string }[]) => new Map(liste.map((x) => [x.id, x.nom]));
  return { metiers: parId(metiers), ouvriers: parId(ouvriers), machines: parId(machines) };
}
type Noms = Awaited<ReturnType<typeof noms>>;

function ongletProjet(classeur: ExcelJS.Workbook, vue: VueProjet, causes: { nom: string; actif: boolean }[], aujourdhui: Jour) {
  const { projet, resultat, retard, retardDepart, donnees } = vue;
  const bilan = bilanProjet(projet.operations);
  const titre = `Projet ${projet.numero}${projet.modele ? ` : ${projet.modele}` : ""}`;
  const f = feuille(classeur, "Projet", titre, `Valeurs calculées par l’application au ${formatJour(aujourdhui)}.`, [27, 25, 3, 36, 18]);
  f.views = [{ state: "frozen", ySplit: 2 }];
  f.pageSetup.fitToHeight = 1; // a short summary: one page

  const fiche: [string, Valeur][] = [
    ["N° de projet", projet.numero],
    ["Client", projet.client],
    ["N° de commande", projet.numeroCommande],
    ["Modèle de chaudière", projet.modele ?? ""],
    ["Priorité", PRIORITES[projet.priorite]],
    ["Statut", STATUTS_PROJET[projet.statut]],
    ["Date de début", jourExcel(projet.dateDebut)],
    ["Livraison promise", jourExcel(projet.livraisonPromise)],
    ["Heures de travail par jour", donnees.heuresParJour],
    ["Situation au", jourExcel(aujourdhui)],
  ];
  const fin: Valeur = resultat?.aConfirmer ? "à confirmer" : (jourExcel(resultat?.fin) ?? "—");
  const resultats: [string, Valeur, string?][] = [
    ["Fin prévue au départ", jourExcel(projet.finPrevueDepart) ?? (projet.statut === "PLANIFIE" ? "Fixée au lancement" : "à confirmer")],
    [projet.statut === "LIVRE" ? "Fin réelle" : "Fin prévue aujourd’hui", fin],
    ["Retard sur le plan de départ (jours)", retardDepart ?? "—"],
    ["Marge avant la livraison (jours)", retard === null ? "—" : 0 - retard],
    ["Avancement", bilan.avancement, "0%"],
    ["Heures prévues", bilan.heuresPrevues],
    ["Heures réelles saisies", bilan.heuresReelles],
    ["Dépassement (heures)", bilan.depassement],
    ["Temps perdu (heures)", bilan.tempsPerdu],
  ];
  const mentions = [
    resultat?.estimation && "estimation",
    resultat?.provisoire && !resultat.aConfirmer && "provisoire (des jours passés ne sont pas validés)",
    resultat?.nonFiable && "date non fiable (opérations non affectées)",
  ].filter(Boolean);
  if (mentions.length) resultats.push(["Remarque sur les dates", mentions.join(", ")]);

  for (const [colonne, texte] of [["A4", "Fiche du projet"], ["D4", "Résultats"]] as const) {
    ecrire(f.getCell(colonne), texte);
    f.getCell(colonne).font = { name: "Arial", size: 10, bold: true };
  }
  fiche.forEach(([nom, valeur], i) => {
    ecrire(f.getCell(5 + i, 1), nom);
    ecrire(f.getCell(5 + i, 2), valeur);
  });
  resultats.forEach(([nom, valeur, format], i) => {
    ecrire(f.getCell(5 + i, 4), nom);
    ecrire(f.getCell(5 + i, 5), valeur, format);
  });

  // Every active cause, and the inactive ones that were used.
  const perdu = bilan.tempsPerduParCause;
  const liste = [...causes.filter((c) => c.actif || perdu[c.nom]).map((c) => c.nom), ...Object.keys(perdu).filter((n) => !causes.some((c) => c.nom === n))];
  ecrire(f.getCell("A17"), "Temps perdu par cause");
  f.getCell("A17").font = { name: "Arial", size: 10, bold: true };
  entetes(f, 18, ["Cause", "Heures perdues"]);
  liste.forEach((nom, i) => {
    ecrire(f.getCell(19 + i, 1), nom);
    ecrire(f.getCell(19 + i, 2), perdu[nom] ?? 0);
  });
  f.autoFilter = `A18:B${18 + Math.max(1, liste.length)}`;
}

function ongletOperations(classeur: ExcelJS.Workbook, vue: VueProjet, noms: Noms) {
  const lignes = calculsOperations(vue);
  const apres = Math.max(3, ...lignes.map((l) => l.operation.apres.length));
  const ouvriers = Math.max(2, ...lignes.map((l) => l.operation.ouvriers.length));
  const suite = (n: number, titre: string, largeur: number) => Array.from({ length: n }, (_, i): [string, number] => [`${titre} ${i + 1}`, largeur]);
  const colonnes: [string, number][] = [
    ["N°", 6], ["Ensemble", 23], ["Pièce", 25], ["Opération", 52], ["Métier", 21], ["Heures prévues", 10],
    ...suite(apres, "Après", 8), ...suite(ouvriers, "Ouvrier", 16),
    ["Machine", 22], ["Statut", 11], ["Heures réelles", 9], ["Temps perdu (h)", 12], ["Cause", 17], ["Début", 14], ["Fin", 14],
    ["Marge (h)", 9], ["Écart (h)", 9], ["N° de plan", 12], ["Matière", 17], ["Remarques", 24],
  ];
  const titres = colonnes.map(([titre]) => titre);
  const f = feuille(classeur, "Opérations", "Opérations du projet", "Heures en heures de travail. Marge vide : opération terminée.", colonnes.map(([, l]) => l));
  const vides = (liste: Valeur[], n: number) => [...liste, ...Array<Valeur>(n - liste.length).fill(null)];
  const col = (titre: string) => titres.indexOf(titre) + 1;

  const contenu = lignes.map(({ operation: o, planifiee: p, reelles, perdues }) => {
    const terminee = o.statut === "TERMINEE";
    const affectes = o.ouvriers.map((id) => noms.ouvriers.get(id)!);
    const causes = [...new Set(o.saisies.filter((s) => s.heuresPerdues > 0).map((s) => s.cause ?? "Autre"))];
    const date = (jour: Jour | null | undefined): Valeur => jourExcel(jour) ?? (terminee ? "—" : "à confirmer");
    return [
      o.numero, o.ensemble, o.piece, o.nom, noms.metiers.get(o.metierId)!, o.heuresPrevues,
      ...vides(o.apres, apres),
      ...vides(p?.nonAffectee ? ["Non affectée"] : affectes, ouvriers),
      o.machineId === null ? null : noms.machines.get(o.machineId)!,
      STATUTS_OPERATION[o.statut],
      reelles,
      perdues || null,
      causes.join(", ") || null,
      date(p?.debut),
      date(p?.fin),
      terminee ? null : p?.marge == null ? "à confirmer" : Math.round(p.marge * 100) / 100,
      terminee ? Math.round((reelles - o.heuresPrevues) * 100) / 100 : null,
      o.numeroPlan || null,
      o.matiere || null,
      o.remarques || null,
    ] satisfies Valeur[];
  });
  tableau(f, 4, titres, contenu, titres.map((t) => (t.includes("(h)") || t.startsWith("Heures") ? HEURES : undefined)));

  // Long texts go to a second line instead of being cut.
  const textes = /^(Ensemble|Pièce|Opération|Métier|Ouvrier \d+|Machine|Matière|Remarques)$/;
  // The title is wider than the first column.
  f.mergeCells("A1:D1");
  f.getRow(1).height = 36;

  contenu.forEach((ligne, i) => {
    let hauteur = 1; // lines of the longest text of the row
    colonnes.forEach(([titre, largeur], j) => {
      if (!textes.test(titre)) return;
      // About one character per unit of width.
      const lignesDuTexte = Math.ceil(String(ligne[j] ?? "").length / largeur);
      hauteur = Math.max(hauteur, lignesDuTexte);
      // Only where needed, and bottom aligned: printed small, Excel cuts the bottom of
      // wrapped and of top aligned cells.
      if (lignesDuTexte > 1) f.getCell(5 + i, j + 1).alignment = { wrapText: true };
    });
    // Taller than on screen needs: this wide tab prints very small and 15 pt rows come out cut.
    f.getRow(5 + i).height = hauteur === 1 ? 22 : hauteur * 16;
    const cellule = (titre: string) => f.getCell(5 + i, col(titre));
    const valeur = (titre: string) => ligne[col(titre) - 1];
    const statut = { Terminée: COULEURS.vert, "En cours": COULEURS.bleu, Bloquée: COULEURS.rouge }[valeur("Statut") as string];
    if (statut) colorer(cellule("Statut"), statut);
    if (valeur("Temps perdu (h)")) colorer(cellule("Temps perdu (h)"), COULEURS.rouge);
    const marge = valeur("Marge (h)");
    if (typeof marge === "number" && marge <= 0) colorer(cellule("Marge (h)"), COULEURS.orange);
    const ecart = valeur("Écart (h)");
    if (typeof ecart === "number" && ecart > 0) colorer(cellule("Écart (h)"), COULEURS.orange);
  });
}

const SEMAINES_DU_MODELE = 10;

/** Hours by week: "Sem. 1" in the header, the Monday above it. */
function semaines(f: ExcelJS.Worksheet, activite: Activite, source: ReturnType<typeof tableauCharge>, lignes: LigneCharge[], parMetier = false) {
  // The model always has ten week columns: the ones after the end of the work stay empty.
  const jusqua = Array.from({ length: Math.max(SEMAINES_DU_MODELE, source.semaines.length) }, (_, i) => source.semaines[i] ?? ajouterJours(source.semaines[0]!, 7 * i));
  const charge = { ...source, semaines: jusqua };
  charge.semaines.forEach((s, i) => ecrire(f.getCell(4, 4 + i), jourExcel(s)));
  tableau(
    f,
    5,
    [...(parMetier ? ["Métier", "Détail"] : ["Ouvrier ou machine", "Métier"]), "Total", ...charge.semaines.map((_, i) => `Sem. ${i + 1}`)],
    lignes.map((l) => [l.nom, l.detail, l.total, ...charge.semaines.map((_, i) => l.semaines[i]?.heures ?? 0)]),
    [undefined, undefined, HEURES, ...charge.semaines.map(() => HEURES_OU_TIRET)],
    1,
  );
  // The color scale is the week of one worker: it means nothing for a whole métier.
  if (parMetier || !lignes.length || !charge.semaines.length) return;
  f.addConditionalFormatting({
    ref: `D6:${f.getColumn(3 + charge.semaines.length).letter}${5 + lignes.length}`,
    rules: [
      {
        type: "colorScale",
        priority: 1,
        cfvo: [{ type: "num", value: 0 }, { type: "num", value: activite.heuresParJour * activite.joursOuvres.length }],
        color: [{ argb: COULEURS.blanc }, { argb: COULEURS.critique }],
      },
    ],
  });
}

function ongletCharge(classeur: ExcelJS.Workbook, activite: Activite, charge: ReturnType<typeof tableauCharge>) {
  const notes = [
    "Le temps perdu est inclus. Semaines du lundi au dimanche.",
    charge.estimation && "Estimation : ce projet n’est pas lancé.",
    charge.sansDate > 0 && `${String(charge.sansDate).replace(".", ",")} h sans date (bloquées ou en pause) ne sont pas comptées.`,
  ].filter(Boolean);
  const f = feuille(classeur, "Charge", "Tableau de charge : heures occupées par semaine", notes.join(" "), [25, 21, 9, ...Array<number>(Math.max(SEMAINES_DU_MODELE, charge.semaines.length)).fill(12)]);
  semaines(f, activite, charge, [...charge.ouvriers, ...charge.machines, ...charge.nonAffectes]);
}

// Never color alone: the same signs as on screen.
const CASES: Record<Exclude<Case, null> | "BLOQUEE", [string, string]> = {
  FAIT: ["✓", COULEURS.fait],
  CRITIQUE: ["!", COULEURS.critique],
  MARGE: ["~", COULEURS.marge],
  INCONNUE: ["?", COULEURS.blanc],
  BLOQUEE: ["■", COULEURS.bloquee],
};

function ongletGantt(classeur: ExcelJS.Workbook, vue: VueProjet, noms: Noms) {
  const lignes = calculsOperations(vue);
  const { jours, lignes: cases, tronque } = grille(
    lignes.map((l) => ({ ...l, id: l.operation.id, statut: l.operation.statut, debutReel: l.planifiee?.debut ?? null, finReelle: l.planifiee?.fin ?? null, marge: l.planifiee?.marge ?? null })),
    vue.calendrier,
  );
  const note = "Vert ✓ : terminée ou déjà fait. Orange ! : aucune marge, un retard décale la livraison. Bleu ~ : il reste de la marge. ? : marge inconnue. Gris ■ : bloquée.";
  const f = feuille(classeur, "Gantt", "Gantt : une colonne par jour ouvré", tronque ? `${note} Seuls les ${jours.length} premiers jours sont affichés.` : note, [6, 45, 20, 31, 11, 10, ...jours.map(() => 4)]);
  const contenu = lignes.map(({ operation: o, planifiee: p }) => [
    o.numero,
    o.nom,
    o.ensemble,
    o.ouvriers.map((id) => noms.ouvriers.get(id)!).join(", ") || (p?.nonAffectee ? "Non affectée" : o.machineId === null ? null : noms.machines.get(o.machineId)!),
    STATUTS_OPERATION[o.statut],
    o.statut === "TERMINEE" || p?.marge == null ? null : Math.round(p.marge * 100) / 100,
  ]);
  tableau(f, 4, ["N°", "Opération", "Ensemble", "Ouvrier ou machine", "Statut", "Marge (h)"], contenu, [], 2);
  f.pageSetup.printTitlesRow = "3:4";

  jours.forEach((jour, i) => {
    ecrire(f.getCell(4, 7 + i), jourExcel(jour), "d");
    f.getCell(4, 7 + i).font = { name: "Arial", size: 10, bold: true };
    colorer(f.getCell(4, 7 + i), COULEURS.entete);
    f.getCell(4, 7 + i).alignment = { horizontal: "center", vertical: "top" };
  });
  // Above each block of five days, the date it starts.
  for (let i = 0; i < jours.length; i += 5) {
    // [$-40C]: French month names, whatever the language of the computer.
    ecrire(f.getCell(3, 7 + i), jourExcel(jours[i]), "[$-40C]d mmm yyyy");
    const dernier = Math.min(i + 4, jours.length - 1);
    if (dernier > i) f.mergeCells(3, 7 + i, 3, 7 + dernier);
  }
  cases.forEach((ligne, i) => {
    const bloquee = lignes[i]!.operation.statut === "BLOQUEE";
    ligne.cases.forEach((sorte, j) => {
      const cle = bloquee ? "BLOQUEE" : sorte;
      if (!cle) return;
      const cellule = f.getCell(5 + i, 7 + j);
      ecrire(cellule, CASES[cle][0]);
      cellule.alignment = { horizontal: "center" };
      colorer(cellule, CASES[cle][1]);
    });
  });
}

function ongletFermes(classeur: ExcelJS.Workbook, fermes: { date: Date; motif: string }[]) {
  const f = feuille(classeur, "Jours fermés", "Jours de fermeture de l'atelier", "Les jours de la semaine non travaillés ne sont pas listés.", [16, 36]);
  tableau(f, 3, ["Date", "Motif"], fermes.map((j) => [j.date, j.motif]));
}

function ongletModele(classeur: ExcelJS.Workbook, { projet }: VueProjet) {
  const titre = projet.modele ? `Modèle de chaudière : ${projet.modele}` : "Caractéristiques techniques";
  const f = feuille(classeur, "Modèle", titre, "Caractéristiques techniques de ce projet.", [34, 72]);
  tableau(f, 4, ["Caractéristique", "Valeur"], projet.caracteristiques.map((c) => [c.nom, c.valeur]));
  projet.caracteristiques.forEach((_, i) => [1, 2].forEach((col) => (f.getCell(5 + i, col).alignment = { wrapText: true, vertical: "top" })));
}

export async function exportCharge(base: PrismaClient, choix: { depuis: Jour; periode: Periode; date: Jour }, aujourdhui: Jour) {
  const { activite } = await lireAtelier(base, aujourdhui);
  const charge = tableauCharge(activite, { depuis: choix.depuis });
  const classeur = nouveauClasseur();
  ongletCharge(classeur, activite, charge);
  const metiers = feuille(classeur, "Par métier", "Charge par métier", "Métier principal des ouvriers.", [25, 21, 9, ...Array<number>(Math.max(SEMAINES_DU_MODELE, charge.semaines.length)).fill(12)]);
  semaines(metiers, activite, charge, [...charge.metiers, ...charge.nonAffectes], true);
  ongletQuiFaitQuoi(classeur, activite, choix);
  return { nom: nomFichier("Charge", aujourdhui), classeur };
}

/** A list, one line per worker, day and operation, so that it can be filtered. */
function ongletQuiFaitQuoi(classeur: ExcelJS.Workbook, activite: Activite, choix: { periode: Periode; date: Jour }) {
  const { jours } = periodeDe(choix.periode, choix.date, activite);
  const { jours: tous, lignes } = quiFaitQuoi(activite, { jours });
  const liste: Valeur[][] = [];
  tous.forEach(({ date, ferme }, i) => {
    if (ferme !== null) liste.push([jourExcel(date), null, null, null, null, null, null, null, "Atelier fermé", ferme || null]);
    for (const l of lignes) {
      const { absence, travaux } = l.jours[i]!;
      if (absence && ferme === null) liste.push([jourExcel(date), l.nom, l.metier, null, null, null, null, null, "Absent", absence]);
      for (const t of travaux) liste.push([jourExcel(date), l.nom, l.metier || null, t.projet, t.numero, t.nom, t.heures, t.perdues, t.reel ? "Enregistré" : "Prévu", null]);
    }
  });
  const note = `Du ${formatJour(jours[0] ?? choix.date)} au ${formatJour(jours.at(-1) ?? choix.date)}. Jours validés : heures enregistrées. Autres jours : heures prévues.`;
  const f = feuille(classeur, "Qui fait quoi", "Qui fait quoi", note, [12, 22, 18, 14, 6, 40, 9, 16, 13, 24]);
  tableau(f, 4, ["Date", "Ouvrier", "Métier", "Projet", "N°", "Opération", "Heures", "Heures perdues", "Nature", "Remarque"], liste);
}
