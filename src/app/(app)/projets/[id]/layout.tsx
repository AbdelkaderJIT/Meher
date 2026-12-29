import Link from "next/link";
import { DateLisible } from "@/components/date-lisible";
import { bouton } from "@/components/styles";
import { SousNavigation } from "@/components/sous-navigation";
import { PRIORITES, STATUTS_PROJET } from "@/lib/libelles";
import { aujourdhui, formatJour } from "@/lib/dates";
import { formatNombre } from "@/lib/formats";
import { bilanProjet } from "@/lib/planning/suivi";
import { exigerUtilisateur } from "@/lib/session";
import { chargerProjet } from "./charger";

export default async function LayoutProjet({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  await exigerUtilisateur();
  const { id } = await params;
  const { projet, resultat, joursAValider } = await chargerProjet(id);
  const base = `/projets/${projet.id}`;
  const jour = aujourdhui();
  const bilan = bilanProjet(projet.operations);
  const promise = projet.livraisonPromise;
  const chiffres: [string, React.ReactNode, string?][] = [
    [
      projet.statut === "LIVRE" ? "Terminé le" : "Fin prévue",
      resultat?.aConfirmer ? "à confirmer" : resultat?.fin ? <DateLisible jour={resultat.fin} reference={jour} /> : "—",
      resultat?.estimation ? "estimation" : resultat?.provisoire && !resultat.aConfirmer ? "provisoire" : undefined,
    ],
    ["Livraison promise", promise ? <DateLisible jour={promise} reference={jour} /> : "—"],
    ["Avancement", `${Math.round(bilan.avancement * 100)} %`],
    ["Temps perdu", `${formatNombre(bilan.tempsPerdu)} h`],
  ];
  return (
    <>
      <header className="mb-6">
        <Link href="/projets" className="text-sm font-semibold underline underline-offset-4">← Tous les projets</Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-lg text-doux">
              {[projet.modele, projet.client, STATUTS_PROJET[projet.statut], `Priorité ${PRIORITES[projet.priorite].toLowerCase()}`, projet.archive && "Archivé"].filter(Boolean).join(" · ")}
            </p>
            <h1 className="text-4xl font-bold">Projet {projet.numero}</h1>
          </div>
          {/* A plain link: <Link> could fetch the file in advance. */}
          <a href={`${base}/export`} className={`${bouton} min-h-15 text-lg`}>Exporter en Excel</a>
        </div>
      </header>
      <div className="mb-6 flex flex-wrap gap-x-16 gap-y-4 border-t-2 border-b border-t-encre border-b-trait py-5">
        {chiffres.map(([nom, valeur, mention]) => (
          <div key={nom}>
            <p className="text-sm text-doux">{nom}</p>
            <p className="text-3xl font-bold">{valeur}</p>
            {mention && <p className="text-sm text-doux">{mention}</p>}
          </div>
        ))}
      </div>
      {resultat?.provisoire && joursAValider.length > 0 && (
        <p className="mb-4 rounded-md border border-orange bg-orange-pale px-4 py-3 text-sm">
          Dates provisoires : {joursAValider.length} jour{joursAValider.length > 1 ? "s" : ""} passé{joursAValider.length > 1 ? "s" : ""} à valider depuis le {formatJour(joursAValider[0]!)}. La validation est facultative.{" "}
          <Link href="/suivi" className="font-bold underline underline-offset-4">Ouvrir le suivi du jour</Link>
        </p>
      )}
      {resultat?.nonFiable && (
        <p className="mb-4 rounded-md border border-orange bg-orange-pale px-4 py-3 text-sm">⚠ Date non fiable : des opérations sont « Non affectée ».</p>
      )}
      <SousNavigation titre="Onglets du projet" rubriques={[[base, "Fiche"], [`${base}/gantt`, "Gantt"], [`${base}/operations`, "Opérations"]]} />
      {children}
    </>
  );
}
