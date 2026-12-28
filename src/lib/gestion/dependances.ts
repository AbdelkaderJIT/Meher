import { messageBoucle, trouverBoucle } from "@/lib/planning/dependances";
import { ErreurMetier } from "./erreur";

interface Voisine {
  id: number;
  numero: number;
  dependances: { dependDeId: number }[];
}

/** Id given to an operation that is not created yet. */
export const NOUVELLE = -1;

/** Turns the "Après" numbers into ids, and refuses an unknown number or a loop. */
export function resoudreDependances(autres: Voisine[], moi: number, numero: number, apres: number[], lieu: "modèle" | "projet"): number[] {
  if (autres.some((o) => o.numero === numero)) throw new ErreurMetier(`Le numéro ${numero} est déjà utilisé dans ce ${lieu}.`);
  const dependances = apres.map((n) => {
    if (n === numero) return moi;
    const attendue = autres.find((o) => o.numero === n);
    if (!attendue) throw new ErreurMetier(`« Après » : l’opération ${n} n’existe pas dans ce ${lieu}.`);
    return attendue.id;
  });
  const boucle = trouverBoucle([
    ...autres.map((o) => ({ id: o.id, numero: o.numero, dependances: o.dependances.map((d) => d.dependDeId) })),
    { id: moi, numero, dependances },
  ]);
  if (boucle) throw new ErreurMetier(messageBoucle(boucle));
  return dependances;
}

/**
 * New positions after dragging `id` onto `cible`: after it when coming from above,
 * before it when coming from below. Only the rows that move are returned.
 */
export function placer(liste: { id: number; ordre: number }[], id: number, cible: number): { id: number; ordre: number }[] {
  const de = liste.findIndex((o) => o.id === id);
  const vers = liste.findIndex((o) => o.id === cible);
  if (de < 0 || vers < 0 || de === vers) return [];
  const ids = liste.map((o) => o.id);
  ids.splice(de, 1);
  ids.splice(vers, 0, id);
  const ordres = liste.map((o) => o.ordre);
  return ids.map((x, i) => ({ id: x, ordre: ordres[i]! })).filter((x, i) => x.id !== liste[i]!.id);
}
