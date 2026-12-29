"use client";
import { useActionState } from "react";
import { boutonPrincipal, champ, etiquette } from "@/components/styles";
import { seConnecter } from "./actions";


export function FormulaireConnexion() {
  const [etat, action, enCours] = useActionState(seConnecter, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      <label className={etiquette}>
        Adresse e-mail
        <input name="email" placeholder="L’adresse de votre compte" type="email" autoComplete="username" required autoFocus defaultValue={etat.email} className={champ} />
      </label>
      <label className={etiquette}>
        Mot de passe
        <input name="motDePasse" placeholder="Votre mot de passe" type="password" autoComplete="current-password" required className={champ} />
      </label>
      {etat.erreur && (
        <p role="alert" className="rounded-md border border-rouge bg-rouge-leger px-3 py-2 text-sm font-bold text-rouge-fonce">{etat.erreur}</p>
      )}
      <button disabled={enCours} className={`${boutonPrincipal} w-full`}>
        {enCours ? "Connexion…" : "Se connecter"}
      </button>
    </form>
  );
}
