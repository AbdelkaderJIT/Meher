import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ErreurMetier } from "@/lib/gestion/erreur";

export type Resultat = { ok?: string; erreur?: string };

/** Fields of a form; the names in `listes` can be repeated (check boxes). */
export function champs(donnees: FormData, listes: string[] = []): Record<string, unknown> {
  return { ...Object.fromEntries(donnees), ...Object.fromEntries(listes.map((nom) => [nom, donnees.getAll(nom)])) };
}

/** Runs a change and turns the expected problems into a French message. */
export async function executer(travail: () => Promise<unknown>): Promise<Resultat> {
  try {
    await travail();
  } catch (erreur) {
    if (erreur instanceof ErreurMetier) return { erreur: erreur.message };
    if (erreur instanceof z.ZodError) return { erreur: erreur.issues[0]!.message };
    const code = (erreur as { code?: string }).code;
    if (code === "P2002") return { erreur: "Ce nom est déjà utilisé." };
    if (code === "P2003") return { erreur: "Impossible : cet élément est utilisé." };
    if (code === "P2025") return { erreur: "Cet élément n’existe plus. Rechargez la page." };
    throw erreur;
  }
  revalidatePath("/", "layout");
  return { ok: "Enregistré." };
}
