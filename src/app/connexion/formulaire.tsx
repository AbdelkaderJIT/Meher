"use client";
import { useActionState } from "react";
import { seConnecter } from "./actions";

const champ = "mt-1 block w-full rounded-md border border-slate-400 bg-white px-3 py-2.5 text-base";

export function FormulaireConnexion() {
  const [etat, action, enCours] = useActionState(seConnecter, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      <label className="block text-sm font-medium">
        Adresse e-mail
        <input name="email" placeholder="L’adresse de votre compte" type="email" autoComplete="username" required autoFocus defaultValue={etat.email} className={champ} />
      </label>
      <label className="block text-sm font-medium">
        Mot de passe
        <input name="motDePasse" placeholder="Votre mot de passe" type="password" autoComplete="current-password" required className={champ} />
      </label>
      {etat.erreur && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{etat.erreur}</p>
      )}
      <button disabled={enCours} className="w-full rounded-md bg-braise-600 px-4 py-2.5 font-semibold text-white hover:bg-braise-700 disabled:opacity-60">
        {enCours ? "Connexion…" : "Se connecter"}
      </button>
    </form>
  );
}
