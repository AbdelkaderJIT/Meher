import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { hacher, verifier } from "@/lib/mot-de-passe";

export const MAX_ECHECS_PAR_IP = 5;
// The IP address can be forged, so there is also a limit for the whole site.
export const MAX_ECHECS_TOTAL = 50;
export const FENETRE_MINUTES = 15;
export const COOKIE_APPAREIL = "appareil";

export type ResultatConnexion = { ok: true; utilisateurId: number; appareil: string } | { ok: false; raison: "identifiants" | "bloque" };

let hashFactice: Promise<string> | undefined;

interface Compte {
  id: number;
  motDePasseHash: string;
}

// The mark kept by a browser that has logged in. It is signed with the password
// hash: nothing to store, and a new password cancels every mark.
const signer = (alea: string, compte: Compte) => createHmac("sha256", compte.motDePasseHash).update(`appareil.${compte.id}.${alea}`).digest("base64url");

/** The random part of a genuine mark of this account, else null. */
function lireMarque(marque: string | undefined, compte: Compte | null): string | null {
  const [alea, signature, reste] = (marque ?? "").split(".");
  if (!compte || !alea || !signature || reste !== undefined) return null;
  const attendue = Buffer.from(signer(alea, compte));
  const recue = Buffer.from(signature);
  return attendue.length === recue.length && timingSafeEqual(attendue, recue) ? alea : null;
}

export async function tenterConnexion(emailSaisi: string, motDePasse: string, ip: string, marque?: string): Promise<ResultatConnexion> {
  const email = emailSaisi.trim().toLowerCase();
  const depuis = new Date(Date.now() - FENETRE_MINUTES * 60_000);

  const utilisateur = await db().utilisateur.findUnique({ where: { email } });
  // A browser already known has its own count, and the failures of strangers
  // (who can forge their address) cannot lock it out.
  const connu = lireMarque(marque, utilisateur);
  const cle = connu ? `appareil:${connu}` : ip;

  // Recorded before checking, so parallel requests cannot get around the limit.
  await db().echecConnexion.deleteMany({ where: { creeLe: { lt: depuis } } });
  const essai = await db().echecConnexion.create({ data: { email: email.slice(0, 200), ip: cle } });
  const avant = { id: { lt: essai.id } };
  const [siens, total] = await Promise.all([
    db().echecConnexion.count({ where: { ip: cle, ...avant } }),
    db().echecConnexion.count({ where: avant }),
  ]);
  if (siens >= MAX_ECHECS_PAR_IP || (!connu && total >= MAX_ECHECS_TOTAL)) {
    // A refused request does not extend the wait.
    await db().echecConnexion.deleteMany({ where: { id: essai.id } });
    return { ok: false, raison: "bloque" };
  }

  // Same work for an unknown email, so the response time reveals nothing.
  const hash = utilisateur?.motDePasseHash ?? (await (hashFactice ??= hacher("inconnu")));
  const valide = await verifier(motDePasse, hash);
  if (!utilisateur || !valide) return { ok: false, raison: "identifiants" };

  await db().echecConnexion.deleteMany({ where: { OR: [{ ip: { in: [ip, cle] } }, { id: essai.id }] } });
  const alea = randomBytes(16).toString("base64url");
  return { ok: true, utilisateurId: utilisateur.id, appareil: connu ? marque! : `${alea}.${signer(alea, utilisateur)}` };
}
