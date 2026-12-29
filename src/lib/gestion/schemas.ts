import { z } from "zod";
import { estJour, estJourSaisi } from "@/lib/dates";

// Input checks of the Paramètres screens. Every message is shown to the user.

const texte = (max = 200) => z.string().trim().max(max, `${max} caractères au maximum.`).default("");
const obligatoire = (message: string, max = 100) => z.string(message).trim().min(1, message).max(max, `${max} caractères au maximum.`);
const identifiant = (message: string) => z.string(message).regex(/^\d{1,9}$/, message).transform(Number);
const jour = (message: string) =>
  z
    .string(message)
    .refine(estJour, { message, abort: true })
    .refine(estJourSaisi, `${message.replace(/\.$/, "")} : l’année doit être comprise entre 2000 et 2049.`);
/** A field that may stay empty. Not a union: it would replace our message by an English one. */
const facultatif = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === "" ? null : v), schema.nullable());

/** "7,5" or "7.5", two decimals at most: the database would round the rest silently. */
function nombre(nom: string, min: number, max: number, bornes: string) {
  return z.string(`${nom} : saisissez un nombre.`).transform((saisie, ctx) => {
    const propre = saisie.trim().replace(",", ".");
    const refuser = (message: string) => {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    };
    if (!/^-?\d+(\.\d+)?$/.test(propre)) return refuser(`${nom} : saisissez un nombre.`);
    if (/\.\d{3,}$/.test(propre)) return refuser(`${nom} : deux chiffres après la virgule au maximum.`);
    const valeur = Number(propre);
    return valeur < min || valeur > max ? refuser(bornes) : valeur;
  });
}

export const Id = z.number().int().positive();

export const Parametres = z.object({
  nomEntreprise: texte(100),
  heuresParJour: nombre("Les heures par jour", 0.25, 24, "Les heures par jour doivent être comprises entre 0,25 et 24."),
  joursOuvres: z.array(z.coerce.number().int().min(1).max(7)).min(1, "Cochez au moins un jour ouvré."),
  tauxAbsence: nombre("Le taux d’absence", 0, 99, "Le taux d’absence doit être compris entre 0 et 99 %.").transform((t) => Math.round(t * 100) / 10_000),
});

export const Nom = obligatoire("Saisissez un nom.");

export const Ouvrier = z.object({
  nom: Nom,
  metierId: identifiant("Choisissez un métier principal."),
  secondaires: z.array(identifiant("Métier non valide.")).default([]),
});

export const Indisponibilite = z
  .object({
    cible: z.string().regex(/^(ouvrier|machine):\d{1,9}$/, "Choisissez un ouvrier ou une machine."),
    debut: jour("Date de début non valide."),
    fin: jour("Date de fin non valide."),
    motif: texte(),
  })
  .refine((a) => a.fin >= a.debut, "La date de fin doit être après la date de début.")
  .transform(({ cible, ...reste }) => {
    const [type, id] = cible.split(":");
    return { ...reste, ouvrierId: type === "ouvrier" ? Number(id) : null, machineId: type === "machine" ? Number(id) : null };
  });

export const JourFerme = z.object({ date: jour("Date non valide."), motif: texte() });

export const Metier = z.object({ nom: Nom, necessiteOuvrier: z.string().optional().transform((v) => v === "on") });

export const Caracteristiques = z
  .array(z.object({ nom: texte(), valeur: texte(500) }))
  .max(100)
  .transform((lignes) => lignes.filter((l) => l.nom || l.valeur))
  .refine((lignes) => lignes.every((l) => l.nom), "Chaque caractéristique doit avoir un nom.");

const NUMERO = "Le numéro doit être un nombre entier entre 1 et 99999.";

export const Operation = z.object({
  numero: z.string(NUMERO).trim().regex(/^[1-9]\d{0,4}$/, NUMERO).transform(Number),
  ensemble: obligatoire("Saisissez l’ensemble."),
  piece: obligatoire("Saisissez la pièce."),
  nom: obligatoire("Saisissez le nom de l’opération.", 200),
  metierId: identifiant("Choisissez un métier."),
  heuresPrevues: nombre("Les heures prévues", 0, 100_000, "Les heures prévues doivent être comprises entre 0 et 100000."),
  apres: z
    .string()
    .default("")
    .transform((saisie, ctx) => {
      const morceaux = saisie.split(/[,;\s]+/).filter(Boolean);
      if (morceaux.some((m) => !/^\d{1,5}$/.test(m))) {
        ctx.addIssue({ code: "custom", message: "« Après » : saisissez des numéros d’opération séparés par des virgules." });
        return z.NEVER;
      }
      return [...new Set(morceaux.map(Number))];
    }),
  machineId: facultatif(identifiant("Machine non valide.")).default(null),
  matiere: texte(),
});

export const Priorite = z.enum(["URGENTE", "HAUTE", "NORMALE"], "Choisissez une priorité.");

export const Projet = z.object({
  numero: obligatoire("Saisissez le numéro du projet.", 30),
  client: texte(),
  numeroCommande: texte(50),
  priorite: Priorite,
  dateDebut: jour("Date de début non valide."),
  livraisonPromise: facultatif(jour("Date de livraison non valide.")).default(null),
  remarques: texte(2000),
});

export const NouveauProjet = Projet.extend({
  modeleId: facultatif(identifiant("Modèle non valide.")).default(null),
});

export const Ouvriers = z.array(Id).max(20).transform((ids) => [...new Set(ids)]);

export const OperationProjet = Operation.extend({
  numeroPlan: texte(50),
  remarques: texte(1000),
  ouvriers: z.array(identifiant("Ouvrier non valide.")).default([]).transform((ids) => [...new Set(ids)]),
});

export const Changement = z.discriminatedUnion("type", [
  z.object({ type: z.literal("lancer") }),
  z.object({ type: z.literal("priorite"), priorite: Priorite }),
  z.object({ type: z.literal("pause"), pause: z.boolean() }),
]);

export const Jour = jour("Date non valide.");

/** Empty = 0, so that a field can be cleared. */
const heuresDuJour = (nom: string) => z.preprocess((v) => (v === "" ? "0" : v), nombre(nom, 0, 24, `${nom} doivent être comprises entre 0 et 24.`));

export const Journee = z.object({
  lignes: z
    .array(
      z.object({
        operationId: identifiant("Opération non valide."),
        ouvrierId: facultatif(identifiant("Ouvrier non valide.")),
        heuresTravaillees: heuresDuJour("Les heures travaillées"),
        heuresPerdues: heuresDuJour("Les heures perdues"),
        causeId: facultatif(identifiant("Cause non valide.")),
        remarque: texte(500),
      }),
    )
    .max(500),
  operations: z
    .array(
      z.object({
        operationId: identifiant("Opération non valide."),
        terminee: z.boolean(),
        heuresRestantes: facultatif(nombre("Les heures restantes", 0, 100_000, "Les heures restantes doivent être comprises entre 0 et 100000.")),
      }),
    )
    .max(500),
});
