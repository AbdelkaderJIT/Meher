import type { Metadata } from "next";
import { bouton, carte } from "@/components/styles";
import { exigerUtilisateur } from "@/lib/session";
import { Restauration } from "./restauration";

export const metadata: Metadata = { title: "Sauvegarde" };

export default async function PageSauvegarde() {
  await exigerUtilisateur();
  return (
    <>
      <h2 className="mb-4 text-2xl font-bold">Sauvegarde</h2>
      <div className="max-w-xl space-y-6">
        <section className={carte}>
          <h3 className="mb-2 text-lg font-bold">Sauvegarder les données</h3>
          <p className="mb-3 text-sm text-slate-700">
            Un seul fichier avec toutes les données : projets, modèles, ouvriers, machines, suivi et paramètres. Le compte et son mot de
            passe n’y sont pas. Gardez le fichier en lieu sûr, hors de cet ordinateur.
          </p>
          <a href="/parametres/sauvegarde/fichier" download className={`${bouton} inline-block`}>Télécharger la sauvegarde</a>
        </section>
        <section className={carte}>
          <h3 className="mb-2 text-lg font-bold">Restaurer une sauvegarde</h3>
          <p className="mb-3 text-sm text-slate-700">
            La restauration remplace <strong>toutes</strong> les données actuelles par celles du fichier. Le compte ne change pas. Par
            prudence, téléchargez d’abord une sauvegarde des données actuelles.
          </p>
          <Restauration />
        </section>
      </div>
    </>
  );
}
