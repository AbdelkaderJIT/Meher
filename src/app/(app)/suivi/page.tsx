import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EtatVide } from "@/components/page";
import { bouton, champ } from "@/components/styles";
import { aujourdhui, estJourSaisi, formatJour, formatJourLong } from "@/lib/dates";
import { db } from "@/lib/db";
import * as journees from "@/lib/gestion/journee";
import { exigerUtilisateur } from "@/lib/session";
import { Saisie } from "./saisie";

export const metadata: Metadata = { title: "Suivi du jour" };

const ETATS = {
  VALIDEE: ["✓ Validée", "border-green-700 bg-green-50 text-green-900"],
  A_VALIDER: ["À valider", "border-amber-600 bg-amber-50"],
  EN_ATTENTE: ["En attente", "border-slate-500 bg-slate-100"],
  FUTUR: ["À venir", "border-slate-500 bg-slate-100"],
  NON_OUVRE: ["Jour non travaillé", "border-slate-500 bg-slate-200"],
  HORS_SUIVI: ["Hors suivi", "border-slate-500 bg-slate-100"],
} as const;

export default async function PageSuivi({ searchParams }: { searchParams: Promise<{ jour?: string }> }) {
  await exigerUtilisateur();
  const { jour } = await searchParams;
  const maintenant = aujourdhui();
  // The address always names the day, so that validating does not jump to the next one.
  if (!jour || !estJourSaisi(jour)) redirect(`/suivi?jour=${await journees.jourParDefaut(db(), maintenant)}`);
  const j = await journees.lire(db(), jour, maintenant);
  const lien = (date: string) => `/suivi?jour=${date}`;
  const premier = j.joursAValider[0];
  const [nomEtat, couleur] = ETATS[j.etat];
  const vide = j.lignes.length === 0 && !j.operations.some((o) => o.ajoutable);

  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-lg text-doux">Suivi du jour</p>
          <h1 className="text-4xl font-bold first-letter:uppercase">{formatJourLong(j.date)}</h1>
          <h2 className="mt-2">
            <span className={`rounded-md border-2 px-3 py-0.5 text-sm font-bold ${couleur}`}>{nomEtat}</span>
          </h2>
        </div>
        <nav aria-label="Choix du jour" className="flex flex-wrap items-center gap-2">
          <Link href={lien(j.precedent)} className={bouton}>← Jour précédent</Link>
          <form method="get" className="flex items-center gap-2">
            <input type="date" name="jour" aria-label="Jour" defaultValue={j.date} key={j.date} className={`${champ} mt-0 w-52`} />
            <button className={bouton}>Afficher</button>
          </form>
          <Link href={lien(j.suivant)} className={bouton}>Jour suivant →</Link>
        </nav>
      </header>

      {j.joursAValider.length > 0 && (
        <p role="status" className="mb-3 rounded-md border border-orange bg-orange-pale px-4 py-3 text-sm">
          {j.joursAValider.length} jour{j.joursAValider.length > 1 ? "s" : ""} passé{j.joursAValider.length > 1 ? "s" : ""} à valider depuis le {formatJour(premier!)}. La validation est facultative.
          {premier !== j.date && (
            <>
              {" "}
              <Link href={lien(premier!)} className="font-medium underline underline-offset-4">Ouvrir le {formatJour(premier!)}</Link>
            </>
          )}
        </p>
      )}
      {j.etat === "EN_ATTENTE" && (
        <p className="mb-4 text-doux">
          Les jours se valident dans l’ordre : validez d’abord le{" "}
          <Link href={lien(j.prochain!)} className="font-medium underline underline-offset-4">{formatJour(j.prochain!)}</Link>. En attendant, voici ce qui est prévu.
        </p>
      )}
      {j.etat === "FUTUR" && <p className="mb-4 text-doux">Ce qui est prévu, si les jours d’ici là se passent comme prévu.</p>}

      {vide || j.etat === "NON_OUVRE" || j.etat === "HORS_SUIVI" ? (
        <EtatVide titre={j.etat === "NON_OUVRE" ? "Jour non travaillé" : "Rien à saisir ce jour"}>
          {j.etat === "HORS_SUIVI" && j.debutPlanification > j.date ? (
            <>Le suivi {j.dernierValide ? "reprend" : "commence"} le <Link href={lien(j.debutPlanification)} className="underline">{formatJour(j.debutPlanification)}</Link>.</>
          ) : vide ? (
            "Aucun projet lancé : lancez un projet pour suivre les journées."
          ) : (
            "L’atelier ne travaille pas ce jour-là."
          )}
        </EtatVide>
      ) : (
        <Saisie key={`${j.date}-${j.etat}`} journee={j} />
      )}
    </>
  );
}
