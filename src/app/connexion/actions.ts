"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { COOKIE_APPAREIL, FENETRE_MINUTES, tenterConnexion } from "@/lib/connexion";
import { fermerSession, ouvrirSession } from "@/lib/session";

const Formulaire = z.object({
  email: z.string().trim().min(1).max(200),
  motDePasse: z.string().min(1).max(200),
});

export type EtatConnexion = { erreur?: string; email?: string };

export async function seConnecter(_: EtatConnexion, donnees: FormData): Promise<EtatConnexion> {
  const saisie = Formulaire.safeParse(Object.fromEntries(donnees));
  if (!saisie.success) return { erreur: "Saisissez votre adresse e-mail et votre mot de passe." };
  const { email, motDePasse } = saisie.data;

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) || "inconnue";
  const magasin = await cookies();
  const resultat = await tenterConnexion(email, motDePasse, ip, magasin.get(COOKIE_APPAREIL)?.value);
  if (!resultat.ok) {
    return {
      email,
      erreur:
        resultat.raison === "bloque"
          ? `Trop de tentatives. Réessayez dans ${FENETRE_MINUTES} minutes.`
          : "Adresse e-mail ou mot de passe incorrect.",
    };
  }
  // Kept after logging out: it only says this browser has already logged in.
  magasin.set(COOKIE_APPAREIL, resultat.appareil, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 365 * 86_400 });
  await ouvrirSession(resultat.utilisateurId);
  redirect("/");
}

export async function seDeconnecter() {
  await fermerSession();
  redirect("/connexion");
}
