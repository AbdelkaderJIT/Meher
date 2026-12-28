// What the project screens show, calculated from the database at each visit.
import type { PrismaClient } from "@/generated/prisma/client";
import type { Jour } from "@/lib/dates";
import { creerCalendrier } from "@/lib/planning/calendrier";
import { calculer } from "./planning";
import * as projets from "./projets";

export async function vueProjet(base: PrismaClient, id: number, aujourdhui: Jour) {
  const projet = await projets.lire(base, id);
  if (!projet) return null;
  const { donnees, planning } = await calculer(base, aujourdhui, { archives: projet.archive });
  const calendrier = creerCalendrier(donnees);
  const resultat = planning.projets.find((p) => p.projetId === id) ?? null;
  const promise = projet.livraisonPromise;
  return {
    projet,
    resultat,
    donnees,
    joursAValider: planning.joursAValider,
    calendrier,
    /** Working days between "Fin prévue au départ" and today's forecast. */
    retardDepart: resultat?.fin && projet.finPrevueDepart ? calendrier.ecart(projet.finPrevueDepart, resultat.fin) : null,
    /** Working days between the promised delivery and the forecast: positive = late. */
    retard: resultat?.fin && promise ? calendrier.ecart(promise, resultat.fin) : null,
  };
}

export type VueProjet = NonNullable<Awaited<ReturnType<typeof vueProjet>>>;
