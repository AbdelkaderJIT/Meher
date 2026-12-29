import type { Metadata } from "next";
import Link from "next/link";
import { DateLisible } from "@/components/date-lisible";
import { EnTete, EtatVide } from "@/components/page";
import { Pastille } from "@/components/pastille";
import { bouton, boutonPrincipal, cadre, colonne, titreSection } from "@/components/styles";
import { quiFaitQuoi, resumeDuJour } from "@/lib/charge";
import { aujourdhui, formatJourCourt, formatJourLong } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatNombre } from "@/lib/formats";
import { lireAtelier, type Atelier } from "@/lib/gestion/charge";
import type { TypeAlerte } from "@/lib/alertes";
import { PRIORITES, STATUTS_PROJET, texteRetard } from "@/lib/libelles";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Accueil" };

const ALERTES: Record<TypeAlerte, string> = {
  RETARD: "Retard",
  SURCHARGE: "Surcharge",
  INDISPONIBLE: "Indisponibilité",
  METIER: "Métier",
  SANS_OUVRIER: "Sans ouvrier",
  INACTIF: "Désactivé",
  EQUIPE: "Équipe",
};
const RANG = { URGENTE: 0, HAUTE: 1, NORMALE: 2 };
const cellule = "border-b border-trait px-3 py-4 xl:px-6 xl:py-6";

function Resultat({ retard }: { retard: number | null }) {
  if (retard === null) return <>—</>;
  return <Pastille teinte={retard > 0 ? "rouge" : retard === 0 ? "orange" : "vert"}>{retard === 0 ? "Juste à temps" : texteRetard(retard)}</Pastille>;
}

function LigneProjet({ p, jour }: { p: Atelier["projets"][number]; jour: string }) {
  const { resultat } = p;
  const pourcent = Math.round(p.bilan.avancement * 100);
  const aVenir = pourcent === 0 && p.debut > jour;
  return (
    <tr>
      <th scope="row" className={`${cellule} text-left`}>
        <Link href={`/projets/${p.id}`} className="text-xl font-bold underline underline-offset-4 xl:text-2xl">{p.numero}</Link>
        <span className="block text-sm font-medium text-doux">
          {p.client || p.modele}
          {(p.client || p.modele) && ", "}
          {p.priorite === "URGENTE" ? <strong className="text-rouge">urgente</strong> : PRIORITES[p.priorite].toLowerCase()}
        </span>
        <span className="block text-sm font-medium text-doux">
          {STATUTS_PROJET[p.statut]}
          {p.bilan.tempsPerdu > 0 && ` · ${formatNombre(p.bilan.tempsPerdu)} h perdues`}
        </span>
      </th>
      <td className={cellule}>
        {aVenir ? (
          <span className="text-base font-semibold">Démarre le {formatJourCourt(p.debut, jour)}</span>
        ) : (
          <>
            <span className="text-xl font-bold xl:text-2xl">{pourcent} %</span>
            <span aria-hidden="true" className="mt-1.5 block h-3.5 rounded-full bg-trait-leger">
              <span className="block h-full rounded-full bg-vert" style={{ width: `${pourcent}%` }} />
            </span>
          </>
        )}
      </td>
      <td className={`${cellule} text-2xl font-bold xl:text-3xl`}>
        {resultat.aConfirmer ? <span className="text-xl">à confirmer</span> : resultat.fin ? <DateLisible jour={resultat.fin} reference={jour} /> : "—"}
        {resultat.estimation && <span className="block text-sm font-medium text-doux">estimation</span>}
        {resultat.provisoire && !resultat.aConfirmer && <span className="block text-sm font-medium text-doux">provisoire</span>}
        {p.nonFiable && <span className="block text-sm font-medium text-rouge">⚠ date non fiable</span>}
      </td>
      <td className={`${cellule} text-xl xl:text-2xl`}>{p.promise ? <DateLisible jour={p.promise} reference={jour} /> : "—"}</td>
      <td className={cellule}><Resultat retard={p.retard} /></td>
    </tr>
  );
}

export default async function PageAccueil() {
  await exigerUtilisateur();
  const jour = aujourdhui();
  const { activite, projets, alertes, joursAValider } = await lireAtelier(db(), jour);
  const nouveau = <Link href="/projets?nouveau=1" className={`${bouton} min-h-15 text-lg`}>+ Nouveau projet</Link>;

  if (!projets.length) {
    return (
      <>
        <EnTete surtitre={formatJourLong(jour)} titre="Aucun projet en cours" actions={nouveau} />
        <EtatVide titre="Aucun projet pour le moment">Les projets, leurs dates de fin et les alertes s’afficheront ici.</EtatVide>
      </>
    );
  }

  // Delivered projects last, then the order in which the workshop takes them.
  const tries = projets.toSorted(
    (a, b) =>
      Number(a.statut === "LIVRE") - Number(b.statut === "LIVRE") ||
      RANG[a.priorite] - RANG[b.priorite] ||
      (a.promise ?? "9999").localeCompare(b.promise ?? "9999") ||
      a.id - b.id,
  );
  const enCours = projets.filter((p) => p.statut === "EN_COURS").length;
  const resume = resumeDuJour(activite, jour);
  const occupes = quiFaitQuoi(activite, { jours: [jour] }).lignes.filter((l) => l.jours[0]!.travaux.length || l.jours[0]!.absence);
  const mois = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(new Date(jour));
  const chiffres: [number | string, string][] = [
    ...(resume.ouvert
      ? ([
          [resume.auTravail, resume.auTravail > 1 ? "ouvriers au travail" : "ouvrier au travail"],
          [resume.sansOperation, "sans opération"],
          ...(resume.absents ? [[resume.absents, resume.absents > 1 ? "absents" : "absent"]] : []),
        ] as [number, string][])
      : []),
    [`${formatNombre(resume.perdues)} h`, `perdues en ${mois}`],
  ];

  return (
    <>
      <EnTete surtitre={formatJourLong(jour)} titre={enCours ? `${enCours} projet${enCours > 1 ? "s" : ""} en cours` : "Aucun projet en cours"} actions={nouveau} />
      <div className="space-y-9">
        {joursAValider.length > 0 && (
          <p className="rounded-md border border-orange bg-orange-pale px-4 py-3 text-sm">
            {joursAValider.length === 1 ? "1 jour passé n’est pas validé" : `${joursAValider.length} jours passés ne sont pas validés`} : les dates sont provisoires.{" "}
            <Link href="/suivi" className="font-bold underline underline-offset-4">Ouvrir le suivi du jour</Link>
          </p>
        )}

        <section aria-label="Projets" className={cadre}>
          <table aria-label="Projets" className="w-full border-separate border-spacing-0 [&_tbody_tr:last-child>*]:border-b-0">
            <thead>
              <tr>
                {["Projet", "Avancement", "Fin prévue", "Livraison", "Résultat"].map((t) => <th key={t} scope="col" className={`${colonne} xl:px-6`}>{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {tries.map((p) => <LigneProjet key={p.id} p={p} jour={jour} />)}
            </tbody>
          </table>
        </section>

        <div className="grid gap-12 xl:grid-cols-2">
          <section aria-labelledby="alertes">
            <h2 id="alertes" className={`${titreSection} mb-3`}>À surveiller ({alertes.length})</h2>
            <ul className="border-t-2 border-encre">
              {alertes.map((a) => (
                <li key={a.message} className="border-b border-trait py-4">
                  <span className="font-bold">⚠ {ALERTES[a.type]}.</span>{" "}
                  <Link href={a.lien} className="underline underline-offset-4">{a.message}</Link>
                </li>
              ))}
              {!alertes.length && <li className="border-b border-trait py-4 text-doux">Aucune alerte.</li>}
            </ul>
          </section>

          <section aria-labelledby="travail">
            <h2 id="travail" className={`${titreSection} mb-3`}>Aujourd’hui</h2>
            <div className="space-y-5 border-t-2 border-encre pt-4">
              {!resume.ouvert && <p className="font-bold">L’atelier ne travaille pas aujourd’hui.</p>}
              <dl className="flex flex-wrap gap-x-12 gap-y-5">
                {chiffres.map(([n, texte]) => (
                  <div key={texte} className="flex flex-col">
                    <dt className="order-2">{texte}</dt>
                    <dd className="order-1 text-4xl font-bold">{n}</dd>
                  </div>
                ))}
              </dl>
              <Link href="/suivi" className={`${boutonPrincipal} inline-flex items-center hover:text-white`}>Remplir le suivi du jour</Link>
              {occupes.length > 0 && (
                <details>
                  <summary className="font-bold underline underline-offset-4">Détail par ouvrier</summary>
                  <ul className="mt-3 space-y-1 text-sm">
                    {occupes.map((l) => (
                      <li key={l.id}>
                        <span className="font-bold">{l.nom}</span> :{" "}
                        {[
                          ...(l.jours[0]!.absence ? [`absent (${l.jours[0]!.absence})`] : []),
                          ...l.jours[0]!.travaux.map((t) => `${t.projet} ${t.numero} ${t.nom}, ${formatNombre(t.heures)} h`),
                        ].join(" ; ")}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <p><Link href="/charge?vue=qui" className="underline underline-offset-4">Voir qui fait quoi</Link></p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
