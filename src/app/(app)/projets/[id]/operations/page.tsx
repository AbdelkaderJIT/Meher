import type { Metadata } from "next";
import { db } from "@/lib/db";
import { resumeOperations } from "@/lib/formats";
import { exigerUtilisateur } from "@/lib/session";
import { chargerProjet } from "../charger";
import { lignesOperations } from "../lignes";
import { Tableau } from "./tableau";

export const metadata: Metadata = { title: "Opérations" };

export default async function PageOperations({ params }: { params: Promise<{ id: string }> }) {
  await exigerUtilisateur();
  const { id } = await params;
  const vue = await chargerProjet(id);
  const [metiers, machines, ouvriers] = await Promise.all([
    db().metier.findMany({ orderBy: { ordre: "asc" }, select: { id: true, nom: true, actif: true } }),
    db().machine.findMany({ orderBy: { nom: "asc" }, select: { id: true, nom: true, actif: true } }),
    db().ouvrier.findMany({ orderBy: { nom: "asc" }, select: { id: true, nom: true, actif: true, metier: { select: { nom: true } } } }),
  ]);
  const etat = vue.projet.archive ? "archivé" : vue.projet.statut === "LIVRE" ? "livré" : null;
  return (
    <>
      <p className="mb-2 text-slate-600">{resumeOperations(vue.projet.operations)}</p>
      {etat && <p className="mb-2 rounded-md border border-slate-300 bg-slate-100 px-3 py-2 text-sm">Ce projet est {etat} : ses opérations ne se modifient plus.</p>}
      <Tableau
        lectureSeule={etat !== null}
        projetId={vue.projet.id}
        operations={lignesOperations(vue)}
        metiers={metiers}
        machines={machines}
        ouvriers={ouvriers.map(({ metier, ...o }) => ({ ...o, metier: metier.nom }))}
      />
    </>
  );
}
