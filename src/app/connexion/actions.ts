"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { FENETRE_MINUTES, tenterConnexion } from "@/lib/connexion";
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
  const resultat = await tenterConnexion(email, motDePasse, ip);
  if (!resultat.ok) {
    return {
      email,
      erreur:
        resultat.raison === "bloque"
          ? `Trop de tentatives. Réessayez dans ${FENETRE_MINUTES} minutes.`
          : "Adresse e-mail ou mot de passe incorrect.",
    };
  }
  await ouvrirSession(resultat.utilisateurId);
  redirect("/");
}

export async function seDeconnecter() {
  await fermerSession();
  redirect("/connexion");
}
