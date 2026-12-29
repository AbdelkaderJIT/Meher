import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Caracteristiques } from "@/components/caracteristiques";
import { ChampNom } from "@/components/champ-nom";
import { Formulaire } from "@/components/formulaire";
import { carte } from "@/components/styles";
import { db } from "@/lib/db";
import { resumeOperations } from "@/lib/formats";
import * as modeles from "@/lib/gestion/modeles";
import { exigerUtilisateur } from "@/lib/session";
import { enregistrerCaracteristiques, renommerModele } from "../actions";
import { Operations } from "./operations";

export const metadata: Metadata = { title: "Modèle" };

export default async function PageModele({ params }: { params: Promise<{ id: string }> }) {
  await exigerUtilisateur();
  const { id } = await params;
  const modele = /^\d{1,9}$/.test(id) ? await modeles.lire(db(), Number(id)) : null;
  if (!modele) notFound();
  const [metiers, machines] = await Promise.all([
    db().metier.findMany({ orderBy: { ordre: "asc" }, select: { id: true, nom: true, actif: true } }),
    db().machine.findMany({ orderBy: { nom: "asc" }, select: { id: true, nom: true, actif: true } }),
  ]);
  return (
    <div className="space-y-6">
      <div>
        <Link href="/parametres/modeles" className="text-sm underline underline-offset-4">← Tous les modèles</Link>
        <h2 className="mt-1 text-xl font-semibold">{modele.nom}</h2>
        <p className="text-slate-600">{resumeOperations(modele.operations)}</p>
      </div>
      <details className={carte}>
        <summary className="cursor-pointer font-medium">Renommer le modèle</summary>
        <div className="mt-3">
          <Formulaire titre="Renommer le modèle" action={renommerModele.bind(null, modele.id)}><ChampNom aide="Chaudière type" valeur={modele.nom} /></Formulaire>
        </div>
      </details>
      <section>
        <h3 className="mb-2 text-lg font-semibold">Caractéristiques</h3>
        <Caracteristiques enregistrer={enregistrerCaracteristiques.bind(null, modele.id)} initiales={modele.caracteristiques} />
      </section>
      <section>
        <h3 className="mb-2 text-lg font-semibold">Opérations</h3>
        <Operations modeleId={modele.id} operations={modele.operations} metiers={metiers} machines={machines} />
      </section>
    </div>
  );
}
