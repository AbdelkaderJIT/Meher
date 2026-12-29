import type { Metadata } from "next";
import Link from "next/link";
import { EnTete, EtatVide } from "@/components/page";
import { carte } from "@/components/styles";
import { quiFaitQuoi } from "@/lib/charge";
import { aujourdhui, formatJour, formatJourLong } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatNombre } from "@/lib/formats";
import { lireAtelier } from "@/lib/gestion/charge";
import type { TypeAlerte } from "@/lib/alertes";
import { PRIORITES, STATUTS_PROJET, texteRetard } from "@/lib/libelles";
import { creerCalendrier } from "@/lib/planning/calendrier";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Tableau de bord" };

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
const lien = "underline underline-offset-4";

export default async function PageTableauDeBord() {
  await exigerUtilisateur();
  const jour = aujourdhui();
  const { donnees, activite, projets, alertes, joursAValider } = await lireAtelier(db(), jour);
  const enTete = <EnTete titre="Tableau de bord" sousTitre={`Aujourd’hui : ${formatJourLong(jour)}`} />;

  if (!projets.length) {
    return (
      <>
        {enTete}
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
  const travail = quiFaitQuoi(activite, { jours: [jour] });
  const occupes = travail.lignes.filter((l) => l.jours[0]!.travaux.length || l.jours[0]!.absence);
  const ouvert = creerCalendrier(donnees).estOuvre(jour);

  return (
    <>
      {enTete}
      <div className="space-y-6">
        {joursAValider.length > 0 && (
          <p className="rounded-md border border-amber-600 bg-amber-100 px-3 py-2 text-sm">
            {joursAValider.length === 1 ? "1 jour passé n’est pas validé" : `${joursAValider.length} jours passés ne sont pas validés`} : les dates sont provisoires.{" "}
            <Link href="/suivi" className={lien}>Ouvrir le suivi du jour</Link>
          </p>
        )}

        <section aria-labelledby="alertes">
          <h2 id="alertes" className="mb-2 text-lg font-semibold">Alertes ({alertes.length})</h2>
          {alertes.length ? (
            <ul className={`${carte} space-y-1 text-sm`}>
              {alertes.map((a) => (
                <li key={a.message}>
                  <span className="font-semibold">⚠ {ALERTES[a.type]}.</span>{" "}
                  <Link href={a.lien} className={lien}>{a.message}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={`${carte} text-sm text-slate-600`}>Aucune alerte.</p>
          )}
        </section>

        <section aria-labelledby="projets">
          <h2 id="projets" className="mb-2 text-lg font-semibold">Projets</h2>
          <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
            <table aria-label="Projets" className="w-full text-left text-sm">
              <thead className="bg-slate-200">
                <tr>
                  {["Projet", "Priorité", "Statut", "Avancement", "Fin prévue", "Livraison promise", "Retard ou avance", "Temps perdu"].map((t) => (
                    <th key={t} scope="col" className="px-2 py-2 align-bottom font-semibold">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tries.map((p) => {
                  const enRetard = p.retard !== null && p.retard > 0;
                  const pourcent = Math.round(p.bilan.avancement * 100);
                  const { resultat } = p;
                  return (
                    <tr key={p.id} className={`border-t border-slate-200 ${enRetard ? "bg-red-100" : ""}`}>
                      <th scope="row" className="px-2 py-2 font-semibold">
                        <Link href={`/projets/${p.id}`} className={lien}>{p.numero}</Link>
                        <span className="block text-xs font-normal text-slate-600">{p.client || p.modele}</span>
                      </th>
                      <td className="px-2 py-2">{PRIORITES[p.priorite]}</td>
                      <td className="px-2 py-2">{STATUTS_PROJET[p.statut]}</td>
                      <td className="px-2 py-2 tabular-nums">
                        {pourcent} %
                        <span aria-hidden className="mt-1 block h-1.5 w-16 rounded bg-slate-200">
                          <span className="block h-full rounded bg-marine-800" style={{ width: `${pourcent}%` }} />
                        </span>
                      </td>
                      <td className="px-2 py-2 tabular-nums">
                        {resultat.aConfirmer ? "à confirmer" : resultat.fin ? formatJour(resultat.fin) : "—"}
                        {resultat.estimation && <span className="block text-xs text-slate-600">estimation</span>}
                        {resultat.provisoire && !resultat.aConfirmer && <span className="block text-xs text-slate-600">provisoire</span>}
                        {p.nonFiable && <span className="block text-xs text-amber-800">⚠ date non fiable</span>}
                      </td>
                      <td className="px-2 py-2 tabular-nums">{p.promise ? formatJour(p.promise) : "—"}</td>
                      <td className={`px-2 py-2 ${enRetard ? "font-semibold text-red-800" : ""}`}>
                        {enRetard && "⚠ "}
                        {texteRetard(p.retard)}
                      </td>
                      <td className="px-2 py-2 tabular-nums">{formatNombre(p.bilan.tempsPerdu)} h</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="travail">
          <h2 id="travail" className="mb-2 text-lg font-semibold">Travail du jour</h2>
          <div className={`${carte} text-sm`}>
            {!ouvert && <p className="mb-2 font-medium">L’atelier ne travaille pas aujourd’hui.</p>}
            {occupes.length ? (
              <ul className="space-y-1">
                {occupes.map((l) => (
                  <li key={l.id}>
                    <span className="font-semibold">{l.nom}</span> :{" "}
                    {[
                      ...(l.jours[0]!.absence ? [`absent (${l.jours[0]!.absence})`] : []),
                      ...l.jours[0]!.travaux.map((t) => `${t.projet} ${t.numero} ${t.nom}, ${formatNombre(t.heures)} h`),
                    ].join(" ; ")}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-600">Rien de prévu aujourd’hui.</p>
            )}
            <p className="mt-2">
              <Link href="/charge?vue=qui" className={lien}>Voir qui fait quoi</Link>
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
