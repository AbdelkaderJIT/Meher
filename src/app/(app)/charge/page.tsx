import type { Metadata } from "next";
import Link from "next/link";
import { EnTete, EtatVide } from "@/components/page";
import { bouton, champ, etiquette } from "@/components/styles";
import { lundi, premiereSemaine, quiFaitQuoi, tableauCharge } from "@/lib/charge";
import { aujourdhui, estJourSaisi, formatJour } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatNombre } from "@/lib/formats";
import { lireAtelier } from "@/lib/gestion/charge";
import { lirePeriode, periodeDe, PERIODES } from "@/lib/periode";
import { exigerUtilisateur } from "@/lib/session";
import { QuiFaitQuoi } from "./qui-fait-quoi";
import { Tableau } from "./tableau";

export const metadata: Metadata = { title: "Charge" };

type Recherche = Promise<{ vue?: string; projet?: string; depuis?: string; periode?: string; date?: string; projetAffiche?: string; depuisAffiche?: string }>;
export default async function PageCharge({ searchParams }: { searchParams: Recherche }) {
  await exigerUtilisateur();
  const recherche = await searchParams;
  const jour = aujourdhui();
  const { activite, joursAValider } = await lireAtelier(db(), jour);

  const vue = recherche.vue === "qui" ? "qui" : "charge";
  const projet = activite.projets.find((p) => String(p.id) === recherche.projet);
  const periode = lirePeriode(recherche.periode);
  const date = recherche.date && estJourSaisi(recherche.date) ? recherche.date : jour;
  // Another project with the date left as it was: that date belonged to the previous one.
  const changeDeProjet =
    recherche.projetAffiche !== undefined && recherche.projetAffiche !== (recherche.projet ?? "") && recherche.depuis === recherche.depuisAffiche;
  const choisi = !changeDeProjet && recherche.depuis && estJourSaisi(recherche.depuis) ? recherche.depuis : null;
  const depuis = lundi(choisi ?? (projet && premiereSemaine(activite, projet.id)) ?? jour);

  const adresse = (autres: Record<string, string>) => {
    const parametres = new URLSearchParams({ vue, ...(projet && { projet: String(projet.id) }), ...autres });
    return `/charge?${parametres}`;
  };

  const jours = periodeDe(periode, date, activite);
  const vide = premiereSemaine(activite, projet?.id) === null;
  const charge = tableauCharge(activite, { depuis, projetId: projet?.id });

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <EnTete titre="Charge" />
        {/* All projects, from the week and for the period shown. A plain link: <Link> could fetch the file in advance. */}
        <a href={`/charge/export?${new URLSearchParams({ depuis, periode, date })}`} className={bouton}>Exporter en Excel</a>
      </div>
      <nav aria-label="Vues de la charge" className="mb-4 flex flex-wrap gap-2">
        {([["charge", "Tableau de charge"], ["qui", "Qui fait quoi"]] as const).map(([v, nom]) => (
          <Link
            key={v}
            href={adresse({ vue: v })}
            aria-current={vue === v ? "page" : undefined}
            className={`rounded-md border px-3 py-2 text-sm ${vue === v ? "border-marine-900 bg-marine-900 font-semibold text-white underline underline-offset-4" : "border-slate-400 bg-white hover:bg-slate-200"}`}
          >
            {nom}
          </Link>
        ))}
      </nav>

      {/* The key resets the fields when a link changes the address. */}
      <form key={adresse({ depuis, periode, date })} method="get" aria-label="Filtres" className="mb-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="vue" value={vue} />
        <label className={`${etiquette} w-56`}>
          Projet
          <select name="projet" defaultValue={projet?.id ?? ""} className={champ}>
            <option value="">Tous les projets</option>
            {activite.projets.map((p) => <option key={p.id} value={p.id}>{p.numero}{p.archive ? " (archivé)" : ""}</option>)}
          </select>
        </label>
        {vue === "charge" ? (
          <>
            <input type="hidden" name="projetAffiche" value={projet?.id ?? ""} />
            <input type="hidden" name="depuisAffiche" value={depuis} />
            <label className={`${etiquette} w-44`}>À partir du<input type="date" name="depuis" defaultValue={depuis} className={champ} /></label>
          </>
        ) : (
          <>
            <label className={`${etiquette} w-36`}>
              Période
              <select name="periode" defaultValue={periode} className={champ}>
                {Object.entries(PERIODES).map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
              </select>
            </label>
            <label className={`${etiquette} w-44`}>Date<input type="date" name="date" defaultValue={date} className={champ} /></label>
          </>
        )}
        <button className={bouton}>Afficher</button>
      </form>

      {charge.estimation && <p className="mb-2 font-medium">Estimation : ce projet n’est pas lancé, personne n’est encore occupé par lui.</p>}
      {joursAValider.length > 0 && (
        <p className="mb-2 text-sm text-slate-600">Les jours passés non validés ({joursAValider.length}) sont comptés comme prévus.</p>
      )}
      {charge.sansDate > 0 && (
        <p className="mb-2 rounded-md border border-amber-600 bg-amber-100 px-3 py-2 text-sm">
          ⚠ {formatNombre(charge.sansDate)} h sans date (opérations bloquées ou projet en pause) ne sont pas comptées.
        </p>
      )}

      {vue === "qui" ? (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
            <Link href={adresse({ periode, date: jours.avant })} className={bouton}>← Précédent</Link>
            <Link href={adresse({ periode, date: jours.apres })} className={bouton}>Suivant →</Link>
            <span className="text-slate-600">Jours validés : heures enregistrées. Autres jours : heures prévues.</span>
          </div>
          <QuiFaitQuoi tableau={quiFaitQuoi(activite, { jours: jours.jours, projetId: projet?.id })} court={periode === "mois"} />
        </>
      ) : vide ? (
        <EtatVide titre="Aucune charge à afficher">La charge des ouvriers et des machines apparaîtra ici dès qu’un projet sera lancé.</EtatVide>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-600">
            Heures occupées (temps perdu compris) sur les heures disponibles après les congés et les jours fermés, à partir du {formatJour(depuis)}.
          </p>
          <Tableau charge={charge} />
        </>
      )}
    </>
  );
}
