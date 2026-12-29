import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { utilisateurConnecte } from "@/lib/session";
import { FormulaireConnexion } from "./formulaire";

export const metadata: Metadata = { title: "Connexion" };

export default async function PageConnexion() {
  if (await utilisateurConnecte()) redirect("/");
  return (
    <main className="flex min-h-dvh items-center justify-center bg-encre p-4">
      <div className="w-full max-w-md rounded-lg bg-white p-7 shadow-xl">
        <h1 className="text-2xl font-bold">Production chaudières</h1>
        <p className="mt-1 text-doux">Connectez-vous pour accéder à l’atelier.</p>
        <FormulaireConnexion />
      </div>
    </main>
  );
}
