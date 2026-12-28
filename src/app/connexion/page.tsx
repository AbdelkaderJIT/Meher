import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { utilisateurConnecte } from "@/lib/session";
import { FormulaireConnexion } from "./formulaire";

export const metadata: Metadata = { title: "Connexion" };

export default async function PageConnexion() {
  if (await utilisateurConnecte()) redirect("/");
  return (
    <main className="flex min-h-dvh items-center justify-center bg-marine-900 p-4">
      <div className="w-full max-w-sm rounded-lg bg-white p-7 shadow-xl">
        <h1 className="text-xl font-semibold">Planification des chaudières</h1>
        <p className="mt-1 text-sm text-slate-600">Connectez-vous pour accéder à l’atelier.</p>
        <FormulaireConnexion />
      </div>
    </main>
  );
}
