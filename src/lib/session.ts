import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { COOKIE_SESSION } from "@/lib/cookie-session";

const DUREE_JOURS = 7;
const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");

export async function ouvrirSession(utilisateurId: number) {
  const jeton = randomBytes(32).toString("base64url");
  const expireLe = new Date(Date.now() + DUREE_JOURS * 86_400_000);
  await db().$transaction([
    db().session.deleteMany({ where: { expireLe: { lt: new Date() } } }),
    db().session.create({ data: { jetonHash: empreinte(jeton), utilisateurId, expireLe } }),
  ]);
  (await cookies()).set(COOKIE_SESSION, jeton, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expireLe,
  });
}

export async function fermerSession() {
  const magasin = await cookies();
  const jeton = magasin.get(COOKIE_SESSION)?.value;
  if (jeton) await db().session.deleteMany({ where: { jetonHash: empreinte(jeton) } });
  magasin.delete(COOKIE_SESSION);
}

export const utilisateurConnecte = cache(async () => {
  const jeton = (await cookies()).get(COOKIE_SESSION)?.value;
  if (!jeton) return null;
  const session = await db().session.findUnique({
    where: { jetonHash: empreinte(jeton) },
    include: { utilisateur: { select: { id: true, email: true } } },
  });
  return session && session.expireLe > new Date() ? session.utilisateur : null;
});

/** First line of every page and every server action. */
export async function exigerUtilisateur() {
  return (await utilisateurConnecte()) ?? redirect("/connexion");
}

/** First line of every API route: returns a 401 response when not logged in. */
export async function refuserSiAnonyme(): Promise<Response | null> {
  return (await utilisateurConnecte()) ? null : Response.json({ erreur: "Connexion requise." }, { status: 401 });
}
