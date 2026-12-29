import type { Metadata } from "next";
import { EtatVide } from "@/components/page";
import { formatJour, formatJourLong } from "@/lib/dates";
import { grille } from "@/lib/gantt";
import { exigerUtilisateur } from "@/lib/session";
import { chargerProjet } from "../charger";
import { lignesOperations } from "../lignes";
import { Diagramme } from "./diagramme";

export const metadata: Metadata = { title: "Gantt" };

export default async function PageGantt({ params }: { params: Promise<{ id: string }> }) {
  await exigerUtilisateur();
  const { id } = await params;
  const vue = await chargerProjet(id);
  const operations = lignesOperations(vue);
  if (!operations.length) return <EtatVide titre="Aucune opération">Ajoutez des opérations dans l’onglet « Opérations ».</EtatVide>;

  const { jours, lignes, tronque } = grille(
    operations.map((o) => ({ ...o, marge: o.margeHeures })),
    vue.calendrier,
  );
  return (
    <>
      {tronque && (
        <p className="mb-3 rounded-md border border-amber-400 bg-amber-50 px-3 py-2 text-sm">
          ⚠ Le planning est très long : seuls les {jours.length} premiers jours sont affichés. Vérifiez les absences et les dates.
        </p>
      )}
      <Diagramme
        jours={jours.map((j) => ({ cle: j, court: formatJour(j).slice(0, 5), long: formatJourLong(j) }))}
        lignes={operations.map((o, i) => ({
          id: o.id,
          numero: o.numero,
          nom: o.nom,
          groupe: `${o.ensemble} — ${o.piece}`,
          bloquee: o.statut === "BLOQUEE",
          debut: o.debut,
          fin: o.fin,
          marge: o.marge,
          raisons: o.raisons,
          cases: lignes[i]!.cases,
        }))}
      />
    </>
  );
}
