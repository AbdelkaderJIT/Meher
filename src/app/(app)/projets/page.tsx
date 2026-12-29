import type { Metadata } from "next";
import Link from "next/link";
import { Formulaire } from "@/components/formulaire";
import { EnTete, EtatVide } from "@/components/page";
import { bouton, cadre, carte, champ, colonne, etiquette } from "@/components/styles";
import { aujourdhui, depuisBase, formatJour } from "@/lib/dates";
import { db } from "@/lib/db";
import { calculer } from "@/lib/gestion/planning";
import { prochainNumero } from "@/lib/gestion/projets";
import { PRIORITES, STATUTS_PROJET, texteRetard } from "@/lib/libelles";
import { creerCalendrier } from "@/lib/planning/calendrier";
import { exigerUtilisateur } from "@/lib/session";
import { creerProjet } from "./actions";
import { ChampsFiche } from "./champs-fiche";

export const metadata: Metadata = { title: "Projets" };

type Recherche = Promise<{ q?: string; statut?: string; priorite?: string; archives?: string; nouveau?: string }>;

export default async function PageProjets({ searchParams }: { searchParams: Recherche }) {
  await exigerUtilisateur();
  const { q = "", statut = "", priorite = "", archives, nouveau } = await searchParams;
  const jour = aujourdhui();
  const [tous, modeles, numero, { donnees, planning }] = await Promise.all([
    db().projet.findMany({ orderBy: { id: "desc" }, include: { modele: { select: { nom: true } } } }),
    db().modele.findMany({ where: { actif: true }, orderBy: { nom: "asc" }, select: { id: true, nom: true } }),
    prochainNumero(db(), jour.slice(0, 4)),
    calculer(db(), jour, { archives: Boolean(archives) }),
  ]);
  const calendrier = creerCalendrier(donnees);
  const texte = q.trim().toLocaleLowerCase("fr");
  const projets = tous.filter(
    (p) =>
      (p.archiveLe !== null) === Boolean(archives) &&
      (!statut || p.statut === statut) &&
      (!priorite || p.priorite === priorite) &&
      (!texte || [p.numero, p.client, p.numeroCommande, p.modele?.nom ?? ""].some((v) => v.toLocaleLowerCase("fr").includes(texte))),
  );
  const options = (libelles: Record<string, string>) => Object.entries(libelles).map(([v, nom]) => <option key={v} value={v}>{nom}</option>);

  return (
    <>
      <EnTete titre="Projets" />
      {/* Open when reached from "+ Nouveau projet" on the home screen. */}
      <details className={`${carte} mb-5`} open={nouveau !== undefined}>
        <summary className="text-lg font-bold">Nouveau projet</summary>
        <div className="mt-4">
          <Formulaire titre="Nouveau projet" envoyer="Créer" action={creerProjet}>
            <label className={`${etiquette} w-72`}>
              Modèle
              <select name="modeleId" defaultValue="" className={champ}>
                <option value="">Sans modèle (partir de zéro)</option>
                {modeles.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
              </select>
            </label>
            <label className={`${etiquette} w-36`}>Priorité<select name="priorite" defaultValue="NORMALE" className={champ}>{options(PRIORITES)}</select></label>
            <ChampsFiche valeurs={{ numero, dateDebut: jour }} />
          </Formulaire>
        </div>
      </details>

      <form className="mb-4 flex flex-wrap items-end gap-3" method="get" aria-label="Filtres">
        <label className={`${etiquette} w-64`}>Recherche<input name="q" defaultValue={q} placeholder="Numéro, client, commande…" className={champ} /></label>
        <label className={`${etiquette} w-40`}>Statut<select name="statut" defaultValue={statut} className={champ}><option value="">Tous</option>{options(STATUTS_PROJET)}</select></label>
        <label className={`${etiquette} w-40`}>Priorité<select name="priorite" defaultValue={priorite} className={champ}><option value="">Toutes</option>{options(PRIORITES)}</select></label>
        <label className="flex min-h-13 items-center gap-2 text-sm"><input type="checkbox" name="archives" value="1" defaultChecked={Boolean(archives)} /> Archivés</label>
        <button className={bouton}>Filtrer</button>
        {(q || statut || priorite || archives) && <Link href="/projets" className="py-2 text-sm underline underline-offset-4">Tout afficher</Link>}
      </form>

      {projets.length === 0 ? (
        <EtatVide titre={tous.length ? "Aucun projet ne correspond" : "Aucun projet"}>
          {tous.length ? "Changez la recherche ou les filtres." : "Créez un premier projet avec « Nouveau projet », à partir d’un modèle ou de zéro."}
        </EtatVide>
      ) : (
        <div className={cadre}>
          <table className="w-full border-separate border-spacing-0 text-left text-sm [&_tbody_tr:last-child>*]:border-b-0">
            <thead>
              <tr>{["Projet", "Client", "Priorité", "Statut", "Fin prévue aujourd’hui", "Livraison promise", "Écart à la promesse"].map((t) => <th key={t} scope="col" className={`${colonne} px-3`}>{t}</th>)}</tr>
            </thead>
            <tbody>
              {projets.map((p) => {
                const r = planning.projets.find((x) => x.projetId === p.id);
                const promise = p.livraisonPromise && depuisBase(p.livraisonPromise);
                const retard = r?.fin && promise ? calendrier.ecart(promise, r.fin) : null;
                return (
                  <tr key={p.id}>
                    <th scope="row" className="border-b border-trait-leger px-3 py-3 font-bold">
                      <Link href={`/projets/${p.id}`} className="text-lg underline underline-offset-4">{p.numero}</Link>
                      {p.modele && <span className="block text-xs font-normal text-doux">{p.modele.nom}</span>}
                    </th>
                    <td className="border-b border-trait-leger px-3 py-3">{p.client}</td>
                    <td className="border-b border-trait-leger px-3 py-3">{PRIORITES[p.priorite]}</td>
                    <td className="border-b border-trait-leger px-3 py-3">{STATUTS_PROJET[p.statut]}</td>
                    <td className="border-b border-trait-leger px-3 py-3 tabular-nums">
                      {r?.aConfirmer ? "à confirmer" : r?.fin ? formatJour(r.fin) : "—"}
                      {r?.estimation && <span className="block text-xs text-doux">estimation</span>}
                      {r?.provisoire && !r.aConfirmer && <span className="block text-xs text-doux">provisoire</span>}
                      {r?.nonFiable && <span className="block text-xs text-rouge">⚠ date non fiable</span>}
                    </td>
                    <td className="border-b border-trait-leger px-3 py-3 tabular-nums">{promise ? formatJour(promise) : "—"}</td>
                    <td className={`border-b border-trait-leger px-3 py-3 ${retard !== null && retard > 0 ? "font-bold text-rouge" : ""}`}>
                      {retard !== null && retard > 0 && "⚠ "}
                      {texteRetard(retard)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
