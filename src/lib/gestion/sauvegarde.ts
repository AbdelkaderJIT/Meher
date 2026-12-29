// Full backup of the data in one file, and its restore. It works through the
// database connection only: pg_dump does not have to exist on the server.
import { gunzipSync, gzipSync } from "node:zlib";
import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { ErreurMetier } from "./erreur";

/** The saved tables, parents before children: the order of the restore. */
export const TABLES = [
  "Parametres",
  "Metier",
  "CauseTempsPerdu",
  "Ouvrier",
  "OuvrierMetier",
  "Machine",
  "Indisponibilite",
  "JourFerme",
  "JourValide",
  "Modele",
  "ModeleCaracteristique",
  "ModeleEnsemble",
  "ModelePiece",
  "ModeleOperation",
  "ModeleOperationDependance",
  "Projet",
  "ChangementPriorite",
  "ProjetCaracteristique",
  "Ensemble",
  "Piece",
  "Operation",
  "OperationDependance",
  "OperationOuvrier",
  "Saisie",
] as const;

// The account and its logins are not saved: the file holds no password, and a
// restore can never lock the user out.
export const TABLES_EXCLUES = ["Utilisateur", "Session", "EchecConnexion", "_prisma_migrations"] as const;

const APPLICATION = "planification-chaudieres";
const VERSION = 1; // of the file format
const TAILLE_MAX = 200_000_000; // once decompressed

const PAS_UNE_SAUVEGARDE = "Ce fichier n’est pas une sauvegarde de cette application.";
const AUTRE_VERSION = "Cette sauvegarde a été faite avec une autre version de l’application : elle ne peut pas être restaurée.";
const ABIMEE = "Cette sauvegarde est incomplète ou abîmée : elle ne peut pas être restaurée.";

type Base = PrismaClient | Prisma.TransactionClient;

/** Name of the last migration: a file is only restored into the same database structure. */
async function versionBase(base: Base) {
  const [ligne] = await base.$queryRaw<{ nom: string }[]>`
    SELECT migration_name AS nom FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name DESC LIMIT 1`;
  return ligne!.nom;
}

export async function sauvegarder(base: PrismaClient): Promise<Uint8Array<ArrayBuffer>> {
  // One snapshot, so that the tables agree with each other.
  const texte = await base.$transaction(
    async (tx) => {
      const tables: string[] = [];
      for (const table of TABLES) {
        // PostgreSQL writes the JSON itself, so days and decimals are kept exactly.
        const [resultat] = await tx.$queryRawUnsafe<{ lignes: string }[]>(`SELECT coalesce(json_agg(t), '[]')::text AS lignes FROM "${table}" t`);
        tables.push(`"${table}":${resultat!.lignes}`);
      }
      const entete = JSON.stringify({ application: APPLICATION, version: VERSION, schema: await versionBase(tx), creeLe: new Date().toISOString() });
      return `${entete.slice(0, -1)},"tables":{${tables.join(",")}}}`;
    },
    { isolationLevel: "RepeatableRead", timeout: 60_000 },
  );
  return new Uint8Array(gzipSync(texte));
}

const Entete = z.object({ application: z.literal(APPLICATION), version: z.number(), schema: z.string() });
const Contenu = z.object({
  creeLe: z.iso.datetime(),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});

/** Checks everything that can be checked before writing: format, version, tables and columns. */
async function lire(base: PrismaClient, fichier: Uint8Array) {
  let brut: unknown;
  try {
    const compresse = fichier[0] === 0x1f && fichier[1] === 0x8b; // some browsers decompress downloads
    const octets = compresse ? gunzipSync(fichier, { maxOutputLength: TAILLE_MAX }) : fichier;
    brut = JSON.parse(Buffer.from(octets).toString("utf8"));
  } catch {
    throw new ErreurMetier(PAS_UNE_SAUVEGARDE);
  }
  const entete = Entete.safeParse(brut);
  if (!entete.success) throw new ErreurMetier(PAS_UNE_SAUVEGARDE);
  if (entete.data.version !== VERSION || entete.data.schema !== (await versionBase(base))) throw new ErreurMetier(AUTRE_VERSION);
  const contenu = Contenu.safeParse(brut);
  if (!contenu.success) throw new ErreurMetier(ABIMEE);

  // PostgreSQL would silently ignore an unknown column and leave a missing one empty.
  const colonnes = await base.$queryRaw<{ table: string; colonne: string }[]>`
    SELECT table_name::text AS "table", column_name::text AS colonne FROM information_schema.columns WHERE table_schema = current_schema()`;
  const tables = {} as Record<(typeof TABLES)[number], Record<string, unknown>[]>;
  for (const table of TABLES) {
    const attendues = colonnes.filter((c) => c.table === table).map((c) => c.colonne);
    const lignes = contenu.data.tables[table];
    const completes = lignes?.every((l) => Object.keys(l).length === attendues.length && attendues.every((c) => Object.hasOwn(l, c)));
    if (!completes) throw new ErreurMetier(ABIMEE);
    tables[table] = lignes!;
  }
  if (tables.Parametres.length !== 1) throw new ErreurMetier(ABIMEE);
  return { creeLe: contenu.data.creeLe, tables, avecId: colonnes.filter((c) => c.colonne === "id").map((c) => c.table) };
}

/** What the file holds, to show before asking for confirmation. */
export async function resumer(base: PrismaClient, fichier: Uint8Array) {
  const { creeLe, tables } = await lire(base, fichier);
  return {
    creeLe,
    projets: tables.Projet.length,
    operations: tables.Operation.length,
    ouvriers: tables.Ouvrier.length,
    modeles: tables.Modele.length,
    joursValides: tables.JourValide.length,
  };
}

/** Replaces all the data, or nothing. */
export async function restaurer(base: PrismaClient, fichier: Uint8Array) {
  const { tables, avecId } = await lire(base, fichier);
  try {
    await base.$transaction(
      async (tx) => {
        // Without CASCADE: a table forgotten in the list makes this fail instead of being emptied.
        await tx.$executeRawUnsafe(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY`);
        for (const table of TABLES) {
          if (!tables[table].length) continue;
          await tx.$executeRawUnsafe(
            `INSERT INTO "${table}" SELECT * FROM json_populate_recordset(NULL::"${table}", $1::json)`,
            JSON.stringify(tables[table]),
          );
        }
        // The rows came with their ids: the next ones must follow them. Done last,
        // because a sequence does not go back if the transaction fails.
        for (const table of TABLES) {
          if (!avecId.includes(table)) continue;
          // Does nothing for "Parametres", which has no sequence.
          await tx.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), coalesce(max(id), 0) + 1, false) FROM "${table}"`);
        }
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
  } catch (erreur) {
    console.error(erreur);
    throw new ErreurMetier("La restauration a échoué : le fichier est peut-être abîmé. Aucune donnée n’a été modifiée.");
  }
}
