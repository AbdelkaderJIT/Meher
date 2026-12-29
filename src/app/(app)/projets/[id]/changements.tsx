"use client";
import { useState, useTransition } from "react";
import { appeler } from "@/components/appeler";
import { BoutonAction, Message } from "@/components/formulaire";
import { bouton, boutonPrincipal, carte, champ, colonne, etiquette } from "@/components/styles";
import { formatJour } from "@/lib/dates";
import type { Changement, LigneApercu } from "@/lib/gestion/projets";
import { PRIORITES, texteRetard } from "@/lib/libelles";
import type { Priorite, StatutProjet } from "@/lib/planning/types";
import type { Resultat } from "@/lib/resultat";
import { apercuChangement, appliquerChangement, archiverProjet, livrerProjet, supprimerProjet } from "../actions";

const date = (jour: string | null) => (jour ? formatJour(jour) : "à confirmer");
/** "2 jours plus tard", "1 jour plus tôt". */
const difference = (ecart: number | null) => (ecart === null ? "—" : ecart === 0 ? "Aucune" : texteRetard(ecart).replace("de retard", "plus tard").replace("d’avance", "plus tôt"));

interface Props {
  id: number;
  numero: string;
  statut: StatutProjet;
  priorite: Priorite;
  archive: boolean;
  /** No work recorded yet. */
  supprimable: boolean;
}

// A change of priority, a pause or a launch is shown first, then confirmed.
export function Changements({ id, numero, statut, priorite, archive, supprimable }: Props) {
  const [apercu, setApercu] = useState<{ changement: Changement; lignes: LigneApercu[] } | null>(null);
  const [etat, setEtat] = useState<Resultat>({});
  const [enCours, demarrer] = useTransition();

  const montrer = (changement: Changement) => {
    setEtat({});
    demarrer(async () => {
      const lignes = await appeler(() => apercuChangement(id, changement));
      if (Array.isArray(lignes)) setApercu({ changement, lignes });
      else setEtat(lignes);
    });
  };
  const confirmer = (changement: Changement) =>
    demarrer(async () => {
      setEtat(await appeler(() => appliquerChangement(id, changement)));
      setApercu(null);
    });

  return (
    <div className={carte}>
      <div className="flex flex-wrap items-end gap-3">
        <label className={`${etiquette} w-40`}>
          Priorité
          {/* Shows the saved priority again after "Annuler". */}
          <select className={champ} value={apercu?.changement.type === "priorite" ? apercu.changement.priorite : priorite} disabled={enCours || archive || statut === "LIVRE"} onChange={(e) => montrer({ type: "priorite", priorite: e.target.value as Priorite })}>
            {Object.entries(PRIORITES).map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
          </select>
        </label>
        {statut === "PLANIFIE" && !archive && <button type="button" className={boutonPrincipal} disabled={enCours} onClick={() => montrer({ type: "lancer" })}>Lancer</button>}
        {statut === "EN_COURS" && <button type="button" className={bouton} disabled={enCours} onClick={() => montrer({ type: "pause", pause: true })}>Mettre en pause</button>}
        {statut === "EN_PAUSE" && <button type="button" className={bouton} disabled={enCours} onClick={() => montrer({ type: "pause", pause: false })}>Reprendre</button>}
        {(statut === "EN_COURS" || statut === "EN_PAUSE") && (
          <BoutonAction action={livrerProjet.bind(null, id)} confirmation={`Marquer le projet ${numero} comme livré ?`}>Marquer livré</BoutonAction>
        )}
        {(statut === "PLANIFIE" || statut === "LIVRE") && (
          <BoutonAction action={archiverProjet.bind(null, id, !archive)} confirmation={archive ? undefined : `Archiver le projet ${numero} ?`}>{archive ? "Désarchiver" : "Archiver"}</BoutonAction>
        )}
        {supprimable && (
          <BoutonAction
            action={supprimerProjet.bind(null, id)}
            confirmation={`Supprimer définitivement le projet ${numero} ? Ses opérations et ses affectations seront effacées, et les dates des autres projets recalculées. Cette action est irréversible.`}
          >
            Supprimer
          </BoutonAction>
        )}
        <Message etat={etat} />
      </div>

      {apercu && (
        <section aria-label="Effet du changement" className="mt-4 border-t border-trait pt-4">
          <h3 className="text-lg font-bold">Effet sur les dates de fin</h3>
          <table className="mt-2 text-left text-sm">
            <thead>
              <tr>{["Projet", "Fin actuelle", "Nouvelle fin", "Différence (jours ouvrés)"].map((t) => <th key={t} scope="col" className={`${colonne} py-2 pr-6 pl-0`}>{t}</th>)}</tr>
            </thead>
            <tbody>
              {apercu.lignes.map((l) => (
                <tr key={l.projetId} className="border-t border-trait-leger">
                  <th scope="row" className="py-2 pr-6 font-bold">{l.numero}</th>
                  <td className="py-2 pr-6 tabular-nums">{date(l.avant)}</td>
                  <td className="py-2 pr-6 tabular-nums">{date(l.apres)}</td>
                  <td className="py-2 pr-6">{difference(l.ecart)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 flex gap-3">
            <button type="button" className={boutonPrincipal} disabled={enCours} onClick={() => confirmer(apercu.changement)}>Confirmer</button>
            <button type="button" className={bouton} disabled={enCours} onClick={() => setApercu(null)}>Annuler</button>
          </div>
        </section>
      )}
    </div>
  );
}
