"use client";
import { Fragment, useState } from "react";
import { Formulaire } from "@/components/formulaire";
import { bouton, carte, champ, etiquette } from "@/components/styles";
import { formatJour } from "@/lib/dates";
import { formatNombre } from "@/lib/formats";
import type { Journee } from "@/lib/gestion/journee";
import { enregistrerJournee } from "./actions";

type Operation = Journee["operations"][number];
interface Ligne {
  cle: number;
  operationId: number;
  ouvrierId: number | null;
  prevu: number | null;
  travaillees: string;
  perdues: string;
  causeId: string;
  remarque: string;
  /** The hours first proposed. */
  defaut: number;
  /** Worked hours typed by hand: lost hours no longer lower them. */
  touchee: boolean;
  ajoutee: boolean;
}

const lire = (texte: string) => Number(texte.trim().replace(",", ".")) || 0;
const petit = "w-full rounded-md border border-slate-400 bg-white px-1.5 py-1.5 text-sm";
const cellule = "px-1 py-1.5 xl:px-2 align-top";

// The day is filled in as planned: only the exceptions are typed.
export function Saisie({ journee }: { journee: Journee }) {
  const { date, etat, heuresParJour } = journee;
  const modifiable = etat === "A_VALIDER" || etat === "VALIDEE";
  const operations = new Map(journee.operations.map((o) => [o.id, o]));
  const ouvriers = new Map(journee.ouvriers.map((w) => [w.id, w]));

  const [lignes, setLignes] = useState<Ligne[]>(() =>
    journee.lignes.map((l, cle) => ({
      cle,
      operationId: l.operationId,
      ouvrierId: l.ouvrierId,
      prevu: l.prevu,
      travaillees: formatNombre(l.travaillees),
      perdues: formatNombre(l.perdues),
      causeId: l.causeId === null ? "" : String(l.causeId),
      remarque: l.remarque,
      defaut: l.travaillees,
      touchee: false,
      ajoutee: false,
    })),
  );
  const [choixTerminee, setChoixTerminee] = useState<Record<number, boolean>>({});
  const [ajout, setAjout] = useState({ ouvrier: "", operation: "" });

  const changer = (cle: number, champs: Partial<Ligne>) => setLignes((toutes) => toutes.map((l) => (l.cle === cle ? { ...l, ...champs } : l)));
  /** The hours proposed less the hours lost. */
  const resteTravaille = (defaut: number, perdues: string) => formatNombre(Math.max(0, Math.round((defaut - lire(perdues)) * 100) / 100));
  const perdre = (l: Ligne, perdues: string) => changer(l.cle, { perdues, ...(!l.touchee && { travaillees: resteTravaille(l.defaut, perdues) }) });

  /** Ticked when the plan ends the operation this day, as long as all its hours are done. */
  const terminee = (o: Operation) => {
    if (o.id in choixTerminee) return choixTerminee[o.id]!;
    if (etat === "VALIDEE") return o.terminee;
    const siennes = lignes.filter((l) => l.operationId === o.id && !l.ajoutee);
    return o.terminee && siennes.reduce((t, l) => t + lire(l.travaillees) - l.defaut, 0) > -0.005;
  };

  // Each worker with their lines; "Sans ouvrier" for heat treatment, drying and the like.
  const groupes = [
    ...journee.ouvriers.filter((w) => w.actif || lignes.some((l) => l.ouvrierId === w.id && !estLibre(l))),
    null,
  ]
    .map((w) => ({ ouvrier: w, lignes: lignes.filter((l) => (w ? l.ouvrierId === w.id && !estLibre(l) : estLibre(l))) }))
    .filter((g) => g.ouvrier || g.lignes.length);

  // A line of an unassigned operation stays in place when a worker is picked on it.
  function estLibre(l: Ligne) {
    const o = operations.get(l.operationId)!;
    return l.ouvrierId === null || (!l.ajoutee && o.nonAffectee && etat === "A_VALIDER");
  }

  const reglees = new Set<number>(); // operation settings are shown once, on its first line

  const ligne = (l: Ligne, qui: string) => {
    const o = operations.get(l.operationId)!;
    const premiere = !reglees.has(o.id);
    reglees.add(o.id);
    const nom = `${qui}, ${o.projet}, opération ${o.numero}`;
    const fige = !modifiable || o.verrouillee;
    return (
      <tr key={l.cle} data-operation={o.numero} data-ouvrier={qui} className="border-t border-slate-200">
        <td className={cellule}>
          <span className="font-medium">{o.numero} — {o.nom}</span>
          <span className="block text-xs text-slate-600">
            {o.projet} · reste {formatNombre(o.reste)} h{o.verrouillee && " · livré ou archivé"}
          </span>
          {o.nonAffectee && <span className="block text-xs font-medium text-amber-800">⚠ Non affectée</span>}
          {o.nonAffectee && !fige && l.ouvrierId === null && !l.ajoutee && etat === "A_VALIDER" && (
            <span className="block text-xs text-slate-600">Indiquez qui a travaillé et combien d’heures.</span>
          )}
          {l.ajoutee && (
            <button type="button" className="text-xs underline underline-offset-4" onClick={() => setLignes(lignes.filter((x) => x.cle !== l.cle))}>
              Retirer la ligne
            </button>
          )}
        </td>
        <td className={`${cellule} tabular-nums`}>{l.prevu === null ? "—" : `${formatNombre(l.prevu)} h`}</td>
        {fige ? (
          <>
            <td className={`${cellule} tabular-nums`}>{etat === "VALIDEE" ? `${l.travaillees} h` : ""}</td>
            <td className={`${cellule} tabular-nums`}>{etat === "VALIDEE" ? `${l.perdues} h` : ""}</td>
            <td className={cellule}>{journee.causes.find((c) => String(c.id) === l.causeId)?.nom}</td>
            <td className={cellule}>{o.terminee ? "✓" : ""}</td>
            <td className={cellule} />
            <td className={cellule}>{l.remarque}</td>
          </>
        ) : (
          <>
            <td className={cellule}>
              <input type="hidden" name="operationId" value={o.id} />
              {o.nonAffectee && !l.ajoutee && etat === "A_VALIDER" ? (
                <select
                  name="ouvrierId"
                  aria-label={`Qui a travaillé, ${o.projet}, opération ${o.numero}`}
                  className={`${petit} mb-1`}
                  value={l.ouvrierId ?? ""}
                  onChange={(e) => {
                    const ouvrierId = e.target.value ? Number(e.target.value) : null;
                    const defaut = ouvrierId ? Math.min(l.prevu ?? 0, o.reste) : 0;
                    changer(l.cle, { ouvrierId, defaut, ...(!l.touchee && { travaillees: resteTravaille(defaut, l.perdues) }) });
                  }}
                >
                  <option value="">Personne</option>
                  {journee.ouvriers.filter((w) => w.actif).map((w) => <option key={w.id} value={w.id}>{w.nom}</option>)}
                </select>
              ) : (
                <input type="hidden" name="ouvrierId" value={l.ouvrierId ?? ""} />
              )}
              <input
                name="travaillees"
                inputMode="decimal"
                aria-label={`Heures travaillées, ${nom}`}
                className={petit}
                value={l.travaillees}
                onFocus={(e) => e.target.select()}
                onChange={(e) => changer(l.cle, { travaillees: e.target.value, touchee: true })}
              />
            </td>
            <td className={cellule}>
              <input name="perdues" inputMode="decimal" aria-label={`Heures perdues, ${nom}`} className={petit} value={l.perdues} onFocus={(e) => e.target.select()} onChange={(e) => perdre(l, e.target.value)} />
            </td>
            <td className={cellule}>
              <select name="causeId" aria-label={`Cause, ${nom}`} className={petit} value={l.causeId} onChange={(e) => changer(l.cle, { causeId: e.target.value })}>
                <option value="">{lire(l.perdues) > 0 ? "Choisir…" : "—"}</option>
                {journee.causes.filter((c) => c.actif || String(c.id) === l.causeId).map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
              </select>
            </td>
            <td className={`${cellule} text-center`}>
              {!premiere ? (
                <span className="text-xs text-slate-500">voir ci-dessus</span>
              ) : o.termineeLe ? (
                <span className="text-xs">le {formatJour(o.termineeLe)}</span>
              ) : (
                <>
                  <input type="hidden" name="op" value={o.id} />
                  <input
                    type="checkbox"
                    name={`terminee_${o.id}`}
                    aria-label={`Terminée, ${o.projet}, opération ${o.numero}`}
                    className="mt-1.5 h-5 w-5"
                    checked={terminee(o)}
                    onChange={(e) => setChoixTerminee({ ...choixTerminee, [o.id]: e.target.checked })}
                  />
                </>
              )}
            </td>
            <td className={cellule}>
              {premiere && !o.termineeLe && !terminee(o) &&
                (o.estimationPlusRecente ? (
                  <span className="text-xs text-slate-600">estimé le {formatJour(o.estimationPlusRecente)}</span>
                ) : (
                  <input
                    name={`reste_${o.id}`}
                    placeholder="en h"
                    inputMode="decimal"
                    aria-label={`Heures restantes, ${o.projet}, opération ${o.numero}`}
                    className={petit}
                    defaultValue={o.heuresRestantes === null ? "" : formatNombre(o.heuresRestantes)}
                  />
                ))}
            </td>
            <td className={cellule}>
              <input name="remarque" placeholder="Note" maxLength={500} aria-label={`Remarque, ${nom}`} className={petit} value={l.remarque} onChange={(e) => changer(l.cle, { remarque: e.target.value })} />
            </td>
          </>
        )}
      </tr>
    );
  };

  const tableau = (
    <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
      {/* Enter must not validate the whole day. */}
      <table className="w-full table-fixed text-left text-sm" onKeyDown={(e) => e.key === "Enter" && e.target instanceof HTMLInputElement && e.preventDefault()}>
        <colgroup>
          <col />
          <col className="w-12 xl:w-16" />
          <col className="w-20 xl:w-24" />
          <col className="w-16 xl:w-20" />
          <col className="w-28 xl:w-40" />
          <col className="w-18 xl:w-24" />
          <col className="w-16 xl:w-20" />
          <col className="w-24 xl:w-48" />
        </colgroup>
        <thead className="bg-slate-200">
          <tr>
            {["Opération", "Prévu", "Travaillées (h)", "Perdues (h)", "Cause", "Terminée", "Nouveau reste (h)", "Remarque"].map((t) => <th key={t} scope="col" className="px-1 py-2 text-xs font-semibold xl:px-2 xl:text-sm">{t}</th>)}
          </tr>
        </thead>
        <tbody>
          {groupes.map(({ ouvrier, lignes: siennes }) => {
            // On a day only shown, the planned hours: its worked hours are not known yet.
            const total = Math.round(siennes.reduce((t, l) => t + (modifiable ? lire(l.travaillees) + lire(l.perdues) : (l.prevu ?? 0)), 0) * 100) / 100;
            const qui = ouvrier?.nom ?? "Sans ouvrier";
            return (
              <Fragment key={ouvrier?.id ?? 0}>
                <tr className="border-t border-slate-300 bg-slate-100">
                  <th colSpan={8} scope="colgroup" className="px-1 py-1.5 font-semibold xl:px-2">
                    {qui}
                    {ouvrier && <span className="font-normal text-slate-600"> · {ouvrier.metier}</span>}
                    {ouvrier?.absence && <span className="ml-2 rounded border border-slate-500 bg-white px-2 text-xs font-medium">Absent : {ouvrier.absence}</span>}
                    {!siennes.length && <span className="ml-2 text-sm font-normal text-slate-500">Rien de prévu</span>}
                    {ouvrier && total > heuresParJour + 0.02 && (
                      <span className="ml-2 text-sm font-medium text-amber-800">⚠ {formatNombre(total)} h pour une journée de {formatNombre(heuresParJour)} h</span>
                    )}
                  </th>
                </tr>
                {siennes.map((l) => ligne(l, qui))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  if (!modifiable) return tableau;

  const ajoutables = journee.operations.filter((o) => o.ajoutable && !o.verrouillee);
  return (
    <Formulaire
      titre="Journée"
      action={enregistrerJournee.bind(null, date)}
      envoyer={etat === "A_VALIDER" ? "Valider la journée" : "Enregistrer les corrections"}
      className="space-y-3"
      barre="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-slate-300 bg-slate-100 py-3"
    >
      {tableau}
      <fieldset className={`${carte} flex flex-wrap items-end gap-3`}>
        <legend className="px-1 font-medium">Travail non prévu</legend>
        {/* Not sent with the day: these two fields only build a new line. */}
        <label className={`${etiquette} w-56`}>
          Ouvrier
          <select form="hors-journee" className={champ} value={ajout.ouvrier} onChange={(e) => setAjout({ ...ajout, ouvrier: e.target.value })}>
            <option value="">Sans ouvrier</option>
            {journee.ouvriers.filter((w) => w.actif).map((w) => <option key={w.id} value={w.id}>{w.nom}</option>)}
          </select>
        </label>
        <label className={`${etiquette} min-w-64 flex-1`}>
          Opération
          <select form="hors-journee" className={champ} value={ajout.operation} onChange={(e) => setAjout({ ...ajout, operation: e.target.value })}>
            <option value="">Choisir l’opération…</option>
            {[...new Set(ajoutables.map((o) => o.projet))].map((projet) => (
              <optgroup key={projet} label={projet}>
                {ajoutables.filter((o) => o.projet === projet).map((o) => <option key={o.id} value={o.id}>{o.numero} — {o.nom}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={bouton}
          disabled={!ajout.operation}
          onClick={() => {
            const ouvrierId = ajout.ouvrier && ouvriers.has(Number(ajout.ouvrier)) ? Number(ajout.ouvrier) : null;
            setLignes([...lignes, { cle: 1 + Math.max(-1, ...lignes.map((l) => l.cle)), operationId: Number(ajout.operation), ouvrierId, prevu: null, travaillees: "0", perdues: "0", causeId: "", remarque: "", defaut: 0, touchee: false, ajoutee: true }]);
            setAjout({ ouvrier: "", operation: "" });
          }}
        >
          Ajouter une ligne
        </button>
      </fieldset>
    </Formulaire>
  );
}
