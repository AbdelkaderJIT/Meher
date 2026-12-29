"use client";
import { Fragment, useState } from "react";
import { Formulaire } from "@/components/formulaire";
import { bouton, cadre, carte, champ, colonne, etiquette } from "@/components/styles";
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
const petit = "min-h-11 w-full rounded-md border-2 border-bord bg-white px-1.5 py-1 text-xs font-semibold xl:text-sm";
const cellule = "border-b border-trait-leger px-1 py-2 align-top xl:px-2";
const choix = "min-h-13 rounded-md border-2 px-4 text-sm font-bold";

// The day is filled in as planned: only the exceptions are typed.
export function Saisie({ journee }: { journee: Journee }) {
  const { date, etat, heuresParJour } = journee;
  const modifiable = etat === "A_VALIDER" || etat === "VALIDEE";
  const operations = new Map(journee.operations.map((o) => [o.id, o]));
  const ouvriers = new Map(journee.ouvriers.map((w) => [w.id, w]));

  // The day as first shown: what "Comme prévu" goes back to.
  const [depart] = useState<Ligne[]>(() =>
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
  const [lignes, setLignes] = useState(depart);
  // The fields of "Nouveau reste" keep their own value: a new key empties one of them.
  const [remises, setRemises] = useState<Record<number, number>>({});
  const [restesSaisis, setRestesSaisis] = useState<Set<number>>(new Set());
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

  const cleDe = (g: (typeof groupes)[number]) => g.ouvrier?.id ?? 0;
  /** Open from the start: the lines that already tell more than the plan, or need an answer. */
  const aVoir = (l: Ligne) => {
    const o = operations.get(l.operationId)!;
    if (lire(l.perdues) > 0 || l.remarque !== "") return true;
    if (etat === "VALIDEE") return l.prevu === null;
    if (etat !== "A_VALIDER") return false;
    // Nobody assigned, or all the hours used without the operation being finished.
    const proposees = depart.filter((x) => x.operationId === o.id).reduce((t, x) => t + lire(x.travaillees), 0);
    return o.nonAffectee || (!o.terminee && o.reste > 0 && proposees >= o.reste - 0.005);
  };
  const [ouverts, setOuverts] = useState<Set<number>>(() => new Set(groupes.filter((g) => g.lignes.some(aVoir)).map(cleDe)));
  const ouvrir = (cle: number, ouvert: boolean) => {
    const suite = new Set(ouverts);
    if (ouvert) suite.add(cle);
    else suite.delete(cle);
    setOuverts(suite);
  };
  const tousOuverts = groupes.every((g) => !g.lignes.length || ouverts.has(cleDe(g)));

  /** Back to the day as proposed for these lines, and closed again. */
  const commeAuDepart = (cle: number, siennes: Ligne[]) => {
    const cles = new Set(siennes.map((l) => l.cle));
    const siennesOperations = new Set(siennes.map((l) => l.operationId));
    setLignes(lignes.flatMap((l) => (cles.has(l.cle) ? depart.filter((d) => d.cle === l.cle) : [l])));
    setChoixTerminee(Object.fromEntries(Object.entries(choixTerminee).filter(([id]) => !siennesOperations.has(Number(id)))));
    setRemises({ ...remises, ...Object.fromEntries([...siennesOperations].map((id) => [id, (remises[id] ?? 0) + 1])) });
    setRestesSaisis(new Set([...restesSaisis].filter((id) => !siennesOperations.has(id))));
    ouvrir(cle, false);
  };

  /** Something differs from the day as proposed: closed lines must still show it. */
  const modifie = (siennes: Ligne[]) =>
    siennes.some((l) => {
      const d = depart.find((x) => x.cle === l.cle);
      if (!d || l.operationId in choixTerminee || restesSaisis.has(l.operationId)) return true;
      return (["ouvrierId", "travaillees", "perdues", "causeId", "remarque"] as const).some((champ) => l[champ] !== d[champ]);
    });

  // A line of an unassigned operation stays in place when a worker is picked on it.
  function estLibre(l: Ligne) {
    const o = operations.get(l.operationId)!;
    return l.ouvrierId === null || (!l.ajoutee && o.nonAffectee && etat === "A_VALIDER");
  }

  const reglees = new Set<number>(); // operation settings are shown once, on its first line

  const ligne = (l: Ligne, qui: string, ouvert: boolean) => {
    const o = operations.get(l.operationId)!;
    const premiere = !reglees.has(o.id);
    reglees.add(o.id);
    const nom = `${qui}, ${o.projet}, opération ${o.numero}`;
    const fige = !modifiable || o.verrouillee;
    return (
      <tr key={l.cle} data-operation={o.numero} data-ouvrier={qui} hidden={!ouvert} className="bg-slate-50">
        <td className={cellule}>
          <span className="font-semibold">{o.numero} — {o.nom}</span>
          <span className="block text-xs text-doux">
            {o.projet} · reste {formatNombre(o.reste)} h{o.verrouillee && " · livré ou archivé"}
          </span>
          {o.nonAffectee && <span className="block text-xs font-bold text-rouge">⚠ Non affectée</span>}
          {o.nonAffectee && !fige && l.ouvrierId === null && !l.ajoutee && etat === "A_VALIDER" && (
            <span className="block text-xs text-doux">Indiquez qui a travaillé et combien d’heures.</span>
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
                    key={remises[o.id] ?? 0}
                    onChange={() => setRestesSaisis(new Set(restesSaisis).add(o.id))}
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

  /** What a worker did, in one line per operation, while the fields are closed. */
  const resume = (siennes: Ligne[]) => (
    <ul className="min-w-0 flex-1 basis-72 space-y-0.5 font-medium">
      {siennes.map((l) => {
        const o = operations.get(l.operationId)!;
        const heures = modifiable ? l.travaillees : l.prevu === null ? "0" : formatNombre(l.prevu);
        return (
          <li key={l.cle}>
            {o.nom}{" "}
            <span className="text-xs text-doux">
              {o.projet}, {heures} h{lire(l.perdues) > 0 && `, ${l.perdues} h perdues`}
            </span>
            {modifiable && (o.termineeLe ? o.termineeLe === date : terminee(o)) && <span className="ml-2 text-xs font-bold text-vert">✓ Terminée</span>}
          </li>
        );
      })}
      {!siennes.length && <li className="text-doux">Rien de prévu</li>}
    </ul>
  );

  const avecLignes = groupes.filter((g) => g.lignes.length);
  const sans = groupes.filter((g) => !g.lignes.length);

  const tableau = (
    <div className="space-y-4">
      <button type="button" className={bouton} onClick={() => setOuverts(new Set(tousOuverts ? [] : avecLignes.map(cleDe)))}>
        {tousOuverts ? "Tout replier" : "Tout détailler"}
      </button>
      <div className={cadre}>
        {/* Enter must not validate the whole day. */}
        <table className="w-full table-fixed border-separate border-spacing-0 text-left text-xs xl:text-sm" onKeyDown={(e) => e.key === "Enter" && e.target instanceof HTMLInputElement && e.preventDefault()}>
          <colgroup>
            <col />
            <col className="w-12 xl:w-16" />
            <col className="w-20 xl:w-28" />
            <col className="w-16 xl:w-22" />
            <col className="w-28 xl:w-42" />
            <col className="w-18 xl:w-24" />
            <col className="w-16 xl:w-22" />
            <col className="w-24 xl:w-44" />
          </colgroup>
          <thead hidden={!avecLignes.some((g) => ouverts.has(cleDe(g)))}>
            <tr>
              {["Opération", "Prévu", "Travaillées (h)", "Perdues (h)", "Cause", "Terminée", "Nouveau reste (h)", "Remarque"].map((t) => <th key={t} scope="col" className={`${colonne} px-1 text-xs xl:px-2`}>{t}</th>)}
            </tr>
          </thead>
          <tbody>
            {avecLignes.map((g) => {
              const { ouvrier, lignes: siennes } = g;
              // On a day only shown, the planned hours: its worked hours are not known yet.
              const total = Math.round(siennes.reduce((t, l) => t + (modifiable ? lire(l.travaillees) + lire(l.perdues) : (l.prevu ?? 0)), 0) * 100) / 100;
              const qui = ouvrier?.nom ?? "Sans ouvrier";
              const cle = cleDe(g);
              const ouvert = ouverts.has(cle);
              const probleme = ouvert || modifie(siennes);
              return (
                <Fragment key={cle}>
                  <tr>
                    <th colSpan={8} scope="colgroup" className="border-b border-trait px-3 py-3 xl:px-5">
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-base">
                        <div className="w-52">
                          <span className="block text-xl font-bold">{qui}</span>
                          {ouvrier && <span className="block text-xs font-medium text-doux">{ouvrier.metier}</span>}
                          {ouvrier?.absence && <span className="mt-1 inline-block rounded border border-bord px-2 text-xs font-bold">Absent : {ouvrier.absence}</span>}
                          {ouvrier && total > heuresParJour + 0.02 && (
                            <span className="block text-xs font-bold text-rouge">⚠ {formatNombre(total)} h pour une journée de {formatNombre(heuresParJour)} h</span>
                          )}
                        </div>
                        {resume(siennes)}
                        <div className="flex flex-wrap gap-2">
                          {etat === "A_VALIDER" ? (
                            <>
                              <button type="button" aria-label={`Comme prévu, ${qui}`} aria-pressed={!probleme} onClick={() => commeAuDepart(cle, siennes)} className={`${choix} border-vert ${probleme ? "bg-white text-vert" : "bg-vert text-white"}`}>
                                Comme prévu
                              </button>
                              <button type="button" aria-label={`Problème, ${qui}`} aria-pressed={probleme} onClick={() => ouvrir(cle, true)} className={`${choix} border-rouge ${probleme ? "bg-rouge text-white" : "bg-white text-rouge"}`}>
                                Problème
                              </button>
                            </>
                          ) : (
                            <button type="button" aria-label={`Détail, ${qui}`} aria-expanded={ouvert} onClick={() => ouvrir(cle, !ouvert)} className={bouton}>
                              {ouvert ? "Fermer" : modifiable ? "Corriger" : "Détail"}
                            </button>
                          )}
                        </div>
                      </div>
                    </th>
                  </tr>
                  {siennes.map((l) => ligne(l, qui, ouvert))}
                </Fragment>
              );
            })}
            {!avecLignes.length && (
              <tr>
                <td colSpan={8} className="px-4 py-4 text-doux">Rien de prévu ce jour.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {sans.length > 0 && (
        <p>
          <strong>Sans opération ce jour :</strong> {sans.map((g) => (g.ouvrier!.absence ? `${g.ouvrier!.nom} (absent : ${g.ouvrier!.absence})` : g.ouvrier!.nom)).join(", ")}
        </p>
      )}
    </div>
  );

  if (!modifiable) return tableau;

  const ajoutables = journee.operations.filter((o) => o.ajoutable && !o.verrouillee);
  const perduesDuJour = Math.round(lignes.reduce((t, l) => t + lire(l.perdues), 0) * 100) / 100;
  return (
    <Formulaire
      titre="Journée"
      action={enregistrerJournee.bind(null, date)}
      envoyer={etat === "A_VALIDER" ? "Valider la journée" : "Enregistrer les corrections"}
      className="space-y-4"
      // The message names an operation: its line must be in sight.
      apresRefus={() => setOuverts(new Set(avecLignes.map(cleDe)))}
      barre="sticky bottom-0 z-20 flex flex-wrap items-center gap-4 border-t border-trait bg-fond py-3"
    >
      {etat === "A_VALIDER" && <p className="text-lg">Tout est rempli comme prévu. Changez seulement ce qui s’est passé autrement.</p>}
      {tableau}
      <p className="font-bold">{perduesDuJour ? `${formatNombre(perduesDuJour)} h perdues ce jour` : "Aucun temps perdu ce jour"}</p>
      <fieldset className={`${carte} flex flex-wrap items-end gap-3`}>
        <legend className="px-1 text-lg font-bold">Travail non prévu</legend>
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
            // The new line must be in sight.
            ouvrir(ouvrierId ?? 0, true);
            setAjout({ ouvrier: "", operation: "" });
          }}
        >
          Ajouter une ligne
        </button>
      </fieldset>
    </Formulaire>
  );
}
