import type { Metadata } from "next";
import Link from "next/link";
import { EnTete, EtatVide } from "@/components/page";
import { bouton, champ, etiquette } from "@/components/styles";
import { ajouterJours, lundi, premiereSemaine, quiFaitQuoi, tableauCharge } from "@/lib/charge";
import { aujourdhui, estJour, formatJour, versBase, type Jour } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatNombre } from "@/lib/formats";
import { lireAtelier } from "@/lib/gestion/charge";
import { exigerUtilisateur } from "@/lib/session";
import { QuiFaitQuoi } from "./qui-fait-quoi";
import { Tableau } from "./tableau";

export const metadata: Metadata = { title: "Charge" };

type Recherche = Promise<{ vue?: string; projet?: string; depuis?: string; periode?: string; date?: string; projetAffiche?: string; depuisAffiche?: string }>;
const PERIODES = { jour: "Jour", semaine: "Semaine", mois: "Mois" } as const;
type Periode = keyof typeof PERIODES;

const jourSemaine = (j: Jour) => versBase(j).getUTCDay() || 7;
const moisSuivant = (j: Jour, sens: 1 | -1) => {
  const date = versBase(`${j.slice(0, 7)}-01`);
  date.setUTCMonth(date.getUTCMonth() + sens);
  return date.toISOString().slice(0, 10);
};

/** The days of the period, and the first day of the periods before and after. */
function periodeDe(periode: Periode, date: Jour, ouvre: (j: Jour) => boolean) {
  const voisin = (sens: 1 | -1) => {
    let j = ajouterJours(date, sens);
    while (!ouvre(j)) j = ajouterJours(j, sens);
    return j;
  };
  const de = (debut: Jour, fin: Jour) => {
    const jours: Jour[] = [];
    for (let j = debut; j < fin; j = ajouterJours(j, 1)) if (ouvre(j)) jours.push(j);
    return jours;
  };
  if (periode === "jour") return { jours: [date], avant: voisin(-1), apres: voisin(1) };
  if (periode === "semaine") {
    const debut = lundi(date);
    return { jours: de(debut, ajouterJours(debut, 7)), avant: ajouterJours(debut, -7), apres: ajouterJours(debut, 7) };
  }
  return { jours: de(`${date.slice(0, 7)}-01`, moisSuivant(date, 1)), avant: moisSuivant(date, -1), apres: moisSuivant(date, 1) };
}

export default async function PageCharge({ searchParams }: { searchParams: Recherche }) {
  await exigerUtilisateur();
  const recherche = await searchParams;
  const jour = aujourdhui();
  const { activite, joursAValider } = await lireAtelier(db(), jour);

  const vue = recherche.vue === "qui" ? "qui" : "charge";
  const projet = activite.projets.find((p) => String(p.id) === recherche.projet);
  const periode: Periode = recherche.periode && recherche.periode in PERIODES ? (recherche.periode as Periode) : "semaine";
  const date = recherche.date && estJour(recherche.date) ? recherche.date : jour;
  // Another project with the date left as it was: that date belonged to the previous one.
  const changeDeProjet =
    recherche.projetAffiche !== undefined && recherche.projetAffiche !== (recherche.projet ?? "") && recherche.depuis === recherche.depuisAffiche;
  const choisi = !changeDeProjet && recherche.depuis && estJour(recherche.depuis) ? recherche.depuis : null;
  const depuis = lundi(choisi ?? (projet && premiereSemaine(activite, projet.id)) ?? jour);

  const adresse = (autres: Record<string, string>) => {
    const parametres = new URLSearchParams({ vue, ...(projet && { projet: String(projet.id) }), ...autres });
    return `/charge?${parametres}`;
  };

  // Days worked outside the usual week, if the settings changed since, stay visible.
  const travailles = new Set(activite.operations.flatMap((o) => o.saisies.map((s) => s.jour)));
  const jours = periodeDe(periode, date, (j) => activite.joursOuvres.includes(jourSemaine(j)) || travailles.has(j));
  const vide = premiereSemaine(activite, projet?.id) === null;
  const charge = tableauCharge(activite, { depuis, projetId: projet?.id });

  return (
    <>
      <EnTete titre="Charge" />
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
