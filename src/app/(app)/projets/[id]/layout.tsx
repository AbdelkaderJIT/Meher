import Link from "next/link";
import { bouton } from "@/components/styles";
import { SousNavigation } from "@/components/sous-navigation";
import { PRIORITES, STATUTS_PROJET } from "@/lib/libelles";
import { formatJour } from "@/lib/dates";
import { exigerUtilisateur } from "@/lib/session";
import { chargerProjet } from "./charger";

export default async function LayoutProjet({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  await exigerUtilisateur();
  const { id } = await params;
  const { projet, resultat, joursAValider } = await chargerProjet(id);
  const base = `/projets/${projet.id}`;
  return (
    <>
      <header className="mb-4">
        <Link href="/projets" className="text-sm underline underline-offset-4">← Tous les projets</Link>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">{projet.numero}{projet.client && ` — ${projet.client}`}</h1>
          {/* A plain link: <Link> could fetch the file in advance. */}
          <a href={`${base}/export`} className={bouton}>Exporter en Excel</a>
        </div>
        <p className="text-slate-600">
          {STATUTS_PROJET[projet.statut]} · Priorité {PRIORITES[projet.priorite].toLowerCase()}
          {projet.archive && " · Archivé"}
          {projet.modele && ` · Modèle : ${projet.modele}`}
        </p>
      </header>
      {resultat?.provisoire && joursAValider.length > 0 && (
        <p className="mb-3 rounded-md border border-amber-400 bg-amber-50 px-3 py-2 text-sm">
          Dates provisoires : {joursAValider.length} jour{joursAValider.length > 1 ? "s" : ""} passé{joursAValider.length > 1 ? "s" : ""} à valider depuis le {formatJour(joursAValider[0]!)}. La validation est facultative.{" "}
          <Link href="/suivi" className="font-medium underline underline-offset-4">Ouvrir le suivi du jour</Link>
        </p>
      )}
      {resultat?.nonFiable && (
        <p className="mb-3 rounded-md border border-amber-400 bg-amber-50 px-3 py-2 text-sm">⚠ Date non fiable : des opérations sont « Non affectée ».</p>
      )}
      <SousNavigation titre="Onglets du projet" rubriques={[[base, "Fiche"], [`${base}/operations`, "Opérations"], [`${base}/gantt`, "Gantt"]]} />
      {children}
    </>
  );
}
