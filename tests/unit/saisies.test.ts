import { describe, expect, it } from "vitest";
import * as S from "@/lib/gestion/schemas";

const erreur = (r: { success: boolean; error?: { issues: { message: string }[] } }) => (r.success ? null : r.error!.issues[0]!.message);
const parametres = { nomEntreprise: "Ateliers", heuresParJour: "7,5", joursOuvres: ["1", "2"], tauxAbsence: "3,5" };
const operation = { numero: "10", ensemble: " Corps ", piece: "Tôles", nom: "Rouler", metierId: "2", heuresPrevues: "4,25", apres: "", machineId: "", matiere: "" };

describe("settings", () => {
  it("accepts the French comma and stores the rate as a fraction", () => {
    expect(S.Parametres.parse(parametres)).toEqual({ nomEntreprise: "Ateliers", heuresParJour: 7.5, joursOuvres: [1, 2], tauxAbsence: 0.035 });
  });
  it.each([
    [{ heuresParJour: "0" }, "Les heures par jour doivent être comprises entre 0,25 et 24."],
    [{ heuresParJour: "25" }, "Les heures par jour doivent être comprises entre 0,25 et 24."],
    [{ heuresParJour: "7,333" }, "Les heures par jour : deux chiffres après la virgule au maximum."],
    [{ heuresParJour: "huit" }, "Les heures par jour : saisissez un nombre."],
    [{ joursOuvres: [] }, "Cochez au moins un jour ouvré."],
    [{ tauxAbsence: "100" }, "Le taux d’absence doit être compris entre 0 et 99 %."],
  ])("refuses %o", (champ, message) => {
    expect(erreur(S.Parametres.safeParse({ ...parametres, ...champ }))).toBe(message);
  });
});

describe("absences", () => {
  const absence = { cible: "ouvrier:3", debut: "2027-01-12", fin: "2027-01-13", motif: "Congé" };
  it("reads the worker or the machine", () => {
    expect(S.Indisponibilite.parse(absence)).toMatchObject({ ouvrierId: 3, machineId: null });
    expect(S.Indisponibilite.parse({ ...absence, cible: "machine:2" })).toMatchObject({ ouvrierId: null, machineId: 2 });
  });
  it("refuses an end before the start, a missing target and an impossible day", () => {
    expect(erreur(S.Indisponibilite.safeParse({ ...absence, fin: "2027-01-11" }))).toBe("La date de fin doit être après la date de début.");
    expect(erreur(S.Indisponibilite.safeParse({ ...absence, cible: "" }))).toBe("Choisissez un ouvrier ou une machine.");
    expect(erreur(S.Indisponibilite.safeParse({ ...absence, debut: "2027-02-30" }))).toBe("Date de début non valide.");
  });
});

describe("model operations", () => {
  it("trims the texts and reads the dependencies as numbers", () => {
    expect(S.Operation.parse({ ...operation, apres: " 170, 190 ; 170 " })).toEqual({
      numero: 10, ensemble: "Corps", piece: "Tôles", nom: "Rouler", metierId: 2, heuresPrevues: 4.25, apres: [170, 190], machineId: null, matiere: "",
    });
  });
  it.each([
    [{ numero: "0" }, "Le numéro doit être un nombre entier entre 1 et 99999."],
    [{ numero: "1,5" }, "Le numéro doit être un nombre entier entre 1 et 99999."],
    [{ heuresPrevues: "-1" }, "Les heures prévues doivent être comprises entre 0 et 100000."],
    [{ apres: "10, abc" }, "« Après » : saisissez des numéros d’opération séparés par des virgules."],
    [{ ensemble: " " }, "Saisissez l’ensemble."],
    [{ metierId: "" }, "Choisissez un métier."],
  ])("refuses %o", (champ, message) => {
    expect(erreur(S.Operation.safeParse({ ...operation, ...champ }))).toBe(message);
  });
});

describe("a day of tracking", () => {
  const ligne = { operationId: "4", ouvrierId: "", heuresTravaillees: "7,5", heuresPerdues: "", causeId: "", remarque: " ok " };
  it("reads hours with a comma, empty as zero, and no worker or cause as none", () => {
    const j = S.Journee.parse({ lignes: [ligne], operations: [{ operationId: "4", terminee: true, heuresRestantes: "" }] });
    expect(j.lignes[0]).toEqual({ operationId: 4, ouvrierId: null, heuresTravaillees: 7.5, heuresPerdues: 0, causeId: null, remarque: "ok" });
    expect(j.operations[0]).toEqual({ operationId: 4, terminee: true, heuresRestantes: null });
  });
  it.each([
    [{ heuresTravaillees: "-1" }, "Les heures travaillées doivent être comprises entre 0 et 24."],
    [{ heuresPerdues: "25" }, "Les heures perdues doivent être comprises entre 0 et 24."],
  ])("refuses %o", (champ, message) => {
    expect(erreur(S.Journee.safeParse({ lignes: [{ ...ligne, ...champ }], operations: [] }))).toBe(message);
  });
});

describe("wrong values are explained in French", () => {
  const journee = (heuresRestantes: string) => S.Journee.safeParse({ lignes: [], operations: [{ operationId: "4", terminee: false, heuresRestantes }] });
  const projet = { numero: "P-1", client: "", numeroCommande: "", priorite: "NORMALE", dateDebut: "2027-01-04", livraisonPromise: "", remarques: "" };

  it.each(["abc", "8h"])("« Nouveau reste » = %s", (saisie) => {
    expect(erreur(journee(saisie))).toBe("Les heures restantes : saisissez un nombre.");
  });

  it("the other fields that may stay empty", () => {
    expect(erreur(S.NouveauProjet.safeParse({ ...projet, modeleId: "x" }))).toBe("Modèle non valide.");
    expect(erreur(S.Projet.safeParse({ ...projet, livraisonPromise: "bientôt" }))).toBe("Date de livraison non valide.");
    expect(S.NouveauProjet.parse({ ...projet, modeleId: "" })).toMatchObject({ modeleId: null, livraisonPromise: null });
    expect(S.Journee.parse({ lignes: [], operations: [{ operationId: "4", terminee: false, heuresRestantes: "" }] }).operations[0]!.heuresRestantes).toBeNull();
  });

  it.each(["0027-01-04", "1999-12-31", "2050-01-01", "9999-12-31"])("a year that is certainly a mistake: %s", (date) => {
    const message = /année doit être comprise entre 2000 et 2049/;
    expect(erreur(S.Indisponibilite.safeParse({ cible: "ouvrier:1", debut: "2027-01-04", fin: date, motif: "" }))).toMatch(message);
    expect(erreur(S.JourFerme.safeParse({ date, motif: "" }))).toMatch(message);
    expect(erreur(S.Projet.safeParse({ ...projet, dateDebut: date }))).toMatch(message);
    expect(erreur(S.Projet.safeParse({ ...projet, livraisonPromise: date }))).toMatch(message);
  });
});
