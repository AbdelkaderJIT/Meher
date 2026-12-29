import type { Metadata } from "next";
import { EtatVide } from "@/components/page";
import { lundi } from "@/lib/charge";
import { aujourdhui, formatJourAbrege, formatJourCourt, formatJourLong } from "@/lib/dates";
import { db } from "@/lib/db";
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
  const ouvriers = new Map((await db().ouvrier.findMany({ select: { id: true, nom: true } })).map((w) => [w.id, w.nom]));
  const jour = aujourdhui();
  return (
    <>
      {tronque && (
        <p className="mb-4 rounded-md border border-orange bg-orange-pale px-4 py-3 text-sm">
          ⚠ Le planning est très long : seuls les {jours.length} premiers jours sont affichés. Vérifiez les absences et les dates.
        </p>
      )}
      <Diagramme
        aujourdhui={jours.find((j) => j >= jour) ?? null}
        jours={jours.map((j) => ({ cle: j, semaine: lundi(j), titreSemaine: formatJourAbrege(lundi(j)), long: formatJourLong(j) }))}
        lignes={operations.map((o, i) => ({
          id: o.id,
          numero: o.numero,
          nom: o.nom,
          ensemble: o.ensemble,
          piece: o.piece,
          qui: o.ouvriers.map((w) => ouvriers.get(w)).join(", "),
          terminee: o.statut === "TERMINEE",
          bloquee: o.statut === "BLOQUEE",
          nonAffectee: o.nonAffectee,
          debut: o.debut,
          fin: o.fin,
          finJour: o.finReelle,
          finCourte: o.finReelle ? formatJourCourt(o.finReelle, jour) : null,
          marge: o.marge,
          raisons: o.raisons,
          cases: lignes[i]!.cases,
        }))}
      />
    </>
  );
}
