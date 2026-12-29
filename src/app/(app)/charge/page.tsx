import type { Metadata } from "next";
import Link from "next/link";
import { EnTete, EtatVide } from "@/components/page";
import { bouton, champ, etiquette, onglet } from "@/components/styles";
import { lundi, premiereSemaine, quiFaitQuoi, tableauCharge } from "@/lib/charge";
import { aujourdhui, estJourSaisi, formatJour, formatJourCourt, formatJourLong } from "@/lib/dates";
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
  const { activite, joursAValider, projets } = await lireAtelier(db(), jour);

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

  const urgents = new Set(projets.filter((p) => p.priorite === "URGENTE").map((p) => p.numero));
  const titrePeriode =
    periode === "jour"
      ? formatJourLong(date)
      : periode === "semaine"
        ? `Semaine du ${formatJourCourt(jours.jours[0] ?? lundi(date), jour)}`
        : new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(date));

  return (
    <>
      <EnTete
        surtitre={projet ? `Projet ${projet.numero}` : "Tous les projets"}
        titre={vue === "qui" ? "Qui fait quoi" : "Tableau de charge"}
        // All projects, from the week and for the period shown. A plain link: <Link> could fetch the file in advance.
        actions={<a href={`/charge/export?${new URLSearchParams({ depuis, periode, date })}`} className={`${bouton} min-h-15 text-lg`}>Exporter en Excel</a>}
      />
      <nav aria-label="Vues de la charge" className="mb-6 flex flex-wrap gap-2">
        {([["charge", "Charge par semaine"], ["qui", "Qui fait quoi"]] as const).map(([v, nom]) => (
          <Link key={v} href={adresse({ vue: v })} aria-current={vue === v ? "page" : undefined} className={onglet(vue === v)}>
            {nom}
          </Link>
        ))}
      </nav>

      {/* The key resets the fields when a link changes the address. */}
      <form key={adresse({ depuis, periode, date })} method="get" aria-label="Filtres" className="mb-5 flex flex-wrap items-end gap-3">
        <input type="hidden" name="vue" value={vue} />
        <label className={`${etiquette} w-60`}>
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
            <label className={`${etiquette} w-52`}>À partir du<input type="date" name="depuis" defaultValue={depuis} className={champ} /></label>
          </>
        ) : (
          <>
            <input type="hidden" name="periode" value={periode} />
            <label className={`${etiquette} w-52`}>Date<input type="date" name="date" defaultValue={date} className={champ} /></label>
          </>
        )}
        <button className={bouton}>Afficher</button>
      </form>

      {charge.estimation && <p className="mb-3 font-bold">Estimation : ce projet n’est pas lancé, personne n’est encore occupé par lui.</p>}
      {joursAValider.length > 0 && (
        <p className="mb-3 text-sm text-doux">Les jours passés non validés ({joursAValider.length}) sont comptés comme prévus.</p>
      )}
      {charge.sansDate > 0 && (
        <p className="mb-3 rounded-md border border-orange bg-orange-pale px-4 py-3 text-sm">
          ⚠ {formatNombre(charge.sansDate)} h sans date (opérations bloquées ou projet en pause) ne sont pas comptées.
        </p>
      )}

      {vue === "qui" ? (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-bold first-letter:uppercase">{titrePeriode}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={adresse({ periode, date: jours.avant })} className={bouton}>← Précédent</Link>
              <nav aria-label="Période" className="flex gap-2">
                {Object.entries(PERIODES).map(([v, nom]) => (
                  <Link key={v} href={adresse({ periode: v, date })} aria-current={periode === v ? "true" : undefined} className={periode === v ? `${bouton} bg-encre text-white hover:bg-encre hover:text-white` : bouton}>
                    {nom}
                  </Link>
                ))}
              </nav>
              <Link href={adresse({ periode, date: jours.apres })} className={bouton}>Suivant →</Link>
            </div>
          </div>
          <p className="mb-3 text-sm text-doux">Jours validés : heures enregistrées. Autres jours : heures prévues.</p>
          <QuiFaitQuoi
            tableau={quiFaitQuoi(activite, { jours: jours.jours, projetId: projet?.id })}
            periode={periode}
            projets={activite.projets.map((p) => ({ numero: p.numero, urgent: urgents.has(p.numero) }))}
            aujourdhui={jour}
          />
        </>
      ) : vide ? (
        <EtatVide titre="Aucune charge à afficher">La charge des ouvriers et des machines apparaîtra ici dès qu’un projet sera lancé.</EtatVide>
      ) : (
        <>
          <p className="mb-3 text-sm text-doux">
            Heures occupées (temps perdu compris) sur les heures disponibles après les congés et les jours fermés, à partir du {formatJour(depuis)}.
          </p>
          <Tableau charge={charge} heuresParSemaine={Math.round(activite.joursOuvres.length * activite.heuresParJour * 100) / 100} />
        </>
      )}
    </>
  );
}
