import { db } from "@/lib/db";
import { hacher, verifier } from "@/lib/mot-de-passe";

export const MAX_ECHECS_PAR_IP = 5;
// The IP address can be forged, so there is also a limit for the whole site.
export const MAX_ECHECS_TOTAL = 50;
export const FENETRE_MINUTES = 15;

export type ResultatConnexion = { ok: true; utilisateurId: number } | { ok: false; raison: "identifiants" | "bloque" };

let hashFactice: Promise<string> | undefined;

export async function tenterConnexion(emailSaisi: string, motDePasse: string, ip: string): Promise<ResultatConnexion> {
  const email = emailSaisi.trim().toLowerCase();
  const depuis = new Date(Date.now() - FENETRE_MINUTES * 60_000);

  // Recorded before checking, so parallel requests cannot get around the limit.
  await db().echecConnexion.deleteMany({ where: { creeLe: { lt: depuis } } });
  const essai = await db().echecConnexion.create({ data: { email: email.slice(0, 200), ip } });
  const avant = { id: { lt: essai.id } };
  const [parIp, total] = await Promise.all([
    db().echecConnexion.count({ where: { ip, ...avant } }),
    db().echecConnexion.count({ where: avant }),
  ]);
  if (parIp >= MAX_ECHECS_PAR_IP || total >= MAX_ECHECS_TOTAL) {
    // A refused request does not extend the wait.
    await db().echecConnexion.deleteMany({ where: { id: essai.id } });
    return { ok: false, raison: "bloque" };
  }

  const utilisateur = await db().utilisateur.findUnique({ where: { email } });
  // Same work for an unknown email, so the response time reveals nothing.
  const hash = utilisateur?.motDePasseHash ?? (await (hashFactice ??= hacher("inconnu")));
  const valide = await verifier(motDePasse, hash);
  if (!utilisateur || !valide) return { ok: false, raison: "identifiants" };

  await db().echecConnexion.deleteMany({ where: { OR: [{ ip }, { id: essai.id }] } });
  return { ok: true, utilisateurId: utilisateur.id };
}
