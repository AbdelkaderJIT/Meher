"use client";
import { Fragment, useOptimistic, useState, useTransition } from "react";
import { appeler } from "@/components/appeler";
import { BoutonAction, Formulaire, Message } from "@/components/formulaire";
import { PoigneeGlisser } from "@/components/poignee-glisser";
import { carte, champ, etiquette } from "@/components/styles";
import { formatNombre } from "@/lib/formats";
import { STATUTS_OPERATION } from "@/lib/libelles";
import type { StatutOperation } from "@/lib/planning/types";
import type { Resultat } from "@/lib/resultat";
import { affecterMachine, affecterOuvriers, bloquerOperation, deplacerOperation, enregistrerOperation, placerOperation, supprimerOperation } from "../../actions";

interface Choix {
  id: number;
  nom: string;
  actif: boolean;
  metier?: string;
}

export interface LigneOperation {
  id: number;
  numero: number;
  ensemble: string;
  piece: string;
  nom: string;
  metierId: number;
  heuresPrevues: number;
  statut: StatutOperation;
  apres: number[];
  ouvriers: number[];
  machineId: number | null;
  matiere: string;
  numeroPlan: string;
  remarques: string;
  /** Calculated by the planning, already in French. */
  debut: string;
  fin: string;
  marge: string;
  /** Sums of the daily tracking. */
  reelles: string;
  perdues: string;
  raisons: string[];
  nonAffectee: boolean;
}

interface Props {
  projetId: number;
  operations: LigneOperation[];
  metiers: Choix[];
  machines: Choix[];
  ouvriers: Choix[];
  /** A delivered or archived project: nothing can be changed. */
  lectureSeule: boolean;
}

const petit = "rounded-md border border-slate-400 bg-white px-2 py-1 text-sm hover:bg-slate-100 disabled:opacity-40";
const caseCellule = "px-1.5 py-1.5 xl:px-2 align-top";

/** Workers and machine of a row, saved as soon as they are picked. */
function Affectation({ o, ouvriers, machines }: { o: LigneOperation; ouvriers: Choix[]; machines: Choix[] }) {
  const [etat, setEtat] = useState<Resultat>({});
  const [enCours, demarrer] = useTransition();
  // The choice shows at once, and comes back if the server refuses it.
  const [choisis, choisir] = useOptimistic(o.ouvriers);
  const [machineId, choisirMachine] = useOptimistic(o.machineId);
  const noms = choisis.map((id) => ouvriers.find((w) => w.id === id)?.nom ?? "");
  const enregistrer = (montrer: () => void, action: () => Promise<Resultat>) => {
    setEtat({});
    demarrer(async () => {
      montrer();
      setEtat(await appeler(action));
    });
  };
  return (
    <>
      <td className={caseCellule}>
        <details>
          <summary className="cursor-pointer underline underline-offset-4" aria-label={`Ouvriers de l’opération ${o.numero}`}>
            {noms.length ? noms.join(", ") : "Choisir"}
          </summary>
          <fieldset disabled={enCours} className="mt-1 max-h-56 min-w-52 overflow-y-auto rounded border border-slate-300 bg-white p-2">
            <legend className="sr-only">Ouvriers de l’opération {o.numero}</legend>
            {ouvriers
              .filter((w) => w.actif || choisis.includes(w.id))
              .map((w) => (
                <label key={w.id} className="flex items-center gap-2 py-0.5">
                  <input
                    type="checkbox"
                    checked={choisis.includes(w.id)}
                    onChange={(e) => {
                      const liste = e.target.checked ? [...choisis, w.id] : choisis.filter((id) => id !== w.id);
                      enregistrer(() => choisir(liste), () => affecterOuvriers(o.id, liste));
                    }}
                  />
                  {w.nom} <span className="text-slate-500">({w.metier})</span>
                </label>
              ))}
          </fieldset>
        </details>
        {o.nonAffectee && <span className="mt-0.5 block text-xs font-medium text-amber-800">⚠ Non affectée</span>}
      </td>
      <td className={caseCellule}>
        <select
          aria-label={`Machine de l’opération ${o.numero}`}
          className="w-28 rounded-md border border-slate-300 bg-white px-1 py-1 xl:w-40"
          value={machineId ?? ""}
          disabled={enCours}
          onChange={(e) => {
            const id = e.target.value ? Number(e.target.value) : null;
            enregistrer(() => choisirMachine(id), () => affecterMachine(o.id, id));
          }}
        >
          <option value="">Aucune</option>
          {machines.filter((m) => m.actif || m.id === machineId).map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
        </select>
        {enCours && <span role="status" className="block text-xs text-slate-600">Enregistrement…</span>}
        {etat.erreur && <Message etat={etat} />}
      </td>
    </>
  );
}

export function Tableau({ projetId, operations, metiers, machines, ouvriers, lectureSeule }: Props) {
  const [modifiee, setModifiee] = useState<number | null>(null);
  const [ouverte, setOuverte] = useState<number | null>(null);
  const prochain = Math.max(0, ...operations.map((o) => o.numero)) + 10;
  const derniere = operations.at(-1);
  const dernierAjout = Math.max(0, ...operations.map((o) => o.id));
  const colonnes = ["N°", "Opération", "Heures", "Ouvriers", "Machine", "Statut", "Début – fin", ...(lectureSeule ? [] : ["Actions"])];

  const suppression = (o: LigneOperation) => {
    const suivantes = operations.filter((x) => x.apres.includes(o.numero)).map((x) => x.numero);
    const attente = suivantes.length ? ` Elle ne sera plus attendue par : ${suivantes.join(", ")}.` : "";
    return `Supprimer l’opération ${o.numero} « ${o.nom} » ?${attente}`;
  };

  const champsOperation = (o: Partial<LigneOperation>) => (
    <>
      <label className={`${etiquette} w-24`}>N°<input name="numero" placeholder="Unique" inputMode="numeric" required defaultValue={o.numero} className={champ} /></label>
      <label className={`${etiquette} w-52`}>Ensemble<input name="ensemble" placeholder="Partie de la chaudière" list="ensembles" required maxLength={100} defaultValue={o.ensemble} className={champ} /></label>
      <label className={`${etiquette} w-52`}>Pièce<input name="piece" placeholder="Pièce de cet ensemble" list="pieces" required maxLength={100} defaultValue={o.piece} className={champ} /></label>
      <label className={`${etiquette} min-w-64 flex-1`}>Opération<input name="nom" placeholder="Travail à faire sur la pièce" required maxLength={200} defaultValue={o.nom} className={champ} /></label>
      <label className={`${etiquette} w-48`}>
        Métier
        <select name="metierId" required defaultValue={o.metierId ?? ""} className={champ}>
          <option value="" disabled>Choisir le métier…</option>
          {metiers.filter((m) => m.actif || m.id === o.metierId).map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
        </select>
      </label>
      <label className={`${etiquette} w-40`}>Heures prévues<input name="heuresPrevues" placeholder="Total en heures" inputMode="decimal" required defaultValue={o.heuresPrevues === undefined ? "" : formatNombre(o.heuresPrevues)} className={champ} /></label>
      <label className={`${etiquette} w-52`}>Après<input name="apres" placeholder="N° à finir avant : 10, 20" defaultValue={o.apres?.join(", ")} className={champ} /></label>
      <label className={`${etiquette} w-48`}>
        Machine
        <select name="machineId" defaultValue={o.machineId ?? ""} className={champ}>
          <option value="">Aucune</option>
          {machines.filter((m) => m.actif || m.id === o.machineId).map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
        </select>
      </label>
      <label className={`${etiquette} w-44`}>Matière<input name="matiere" placeholder="Matériau utilisé" maxLength={200} defaultValue={o.matiere} className={champ} /></label>
      <label className={`${etiquette} w-36`}>N° de plan<input name="numeroPlan" placeholder="Réf. du dessin" maxLength={50} defaultValue={o.numeroPlan} className={champ} /></label>
      <label className={`${etiquette} min-w-64 flex-1`}>Remarques<input name="remarques" placeholder="Note libre, facultative" maxLength={1000} defaultValue={o.remarques} className={champ} /></label>
      <fieldset className="w-full">
        <legend className={etiquette}>Ouvriers</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {ouvriers.filter((w) => w.actif || o.ouvriers?.includes(w.id)).map((w) => (
            <label key={w.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="ouvriers" value={w.id} defaultChecked={o.ouvriers?.includes(w.id)} /> {w.nom}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );

  return (
    <>
      <datalist id="ensembles">{[...new Set(operations.map((o) => o.ensemble))].map((e) => <option key={e} value={e} />)}</datalist>
      <datalist id="pieces">{[...new Set(operations.map((o) => o.piece))].map((p) => <option key={p} value={p} />)}</datalist>

      {operations.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-200">
              <tr>
                {colonnes.map((t) => <th key={t} scope="col" className="px-1.5 py-2 font-semibold xl:px-2">{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {operations.map((o, i) => {
                const avant = operations[i - 1];
                return (
                  <Fragment key={o.id}>
                    {(avant?.ensemble !== o.ensemble || avant.piece !== o.piece) && (
                      <tr className="border-t border-slate-300 bg-slate-100">
                        <th colSpan={colonnes.length} scope="colgroup" className="px-1.5 py-1.5 font-semibold xl:px-2">{o.ensemble} — {o.piece}</th>
                      </tr>
                    )}
                    {modifiee === o.id ? (
                      <tr className="border-t border-slate-200 bg-amber-50">
                        <td colSpan={colonnes.length} className="p-3">
                          <Formulaire titre={`Modifier l’opération ${o.numero}`} action={enregistrerOperation.bind(null, projetId, o.id)} annuler={() => setModifiee(null)} apresSucces={() => setModifiee(null)}>
                            {champsOperation(o)}
                          </Formulaire>
                        </td>
                      </tr>
                    ) : (
                      <tr data-numero={o.numero} data-operation={o.id} className="border-t border-slate-200">
                        <td className={`${caseCellule} whitespace-nowrap tabular-nums`}>
                          {!lectureSeule && <PoigneeGlisser id={o.id} numero={o.numero} placer={placerOperation} />}
                          {o.numero}
                        </td>
                        <td className={caseCellule}>
                          <button type="button" className="text-left underline underline-offset-4" aria-expanded={ouverte === o.id} onClick={() => setOuverte(ouverte === o.id ? null : o.id)}>
                            {o.nom}
                          </button>
                          <span className="block text-xs text-slate-600">
                            {metiers.find((m) => m.id === o.metierId)?.nom}
                            {o.apres.length > 0 && ` · après ${o.apres.join(", ")}`}
                          </span>
                        </td>
                        <td className={`${caseCellule} tabular-nums`}>{formatNombre(o.heuresPrevues)}</td>
                        {lectureSeule ? (
                          <>
                            <td className={caseCellule}>{o.ouvriers.map((id) => ouvriers.find((w) => w.id === id)?.nom).join(", ") || "—"}</td>
                            <td className={caseCellule}>{machines.find((m) => m.id === o.machineId)?.nom ?? "—"}</td>
                          </>
                        ) : (
                          <Affectation o={o} ouvriers={ouvriers} machines={machines} />
                        )}
                        <td className={`${caseCellule} whitespace-nowrap`}>
                          {o.statut === "BLOQUEE" && "⛔ "}
                          {STATUTS_OPERATION[o.statut]}
                        </td>
                        <td className={`${caseCellule} tabular-nums`}>
                          {o.debut}
                          <span className="block">{o.fin}</span>
                        </td>
                        {!lectureSeule && (
                          <td className="px-1.5 py-1 align-top xl:px-2">
                            <div className="grid w-40 grid-cols-2 gap-1">
                              <BoutonAction className={petit} libelle={`Monter l’opération ${o.numero}`} disabled={i === 0} action={deplacerOperation.bind(null, o.id, "haut")}>↑</BoutonAction>
                              <BoutonAction className={petit} libelle={`Descendre l’opération ${o.numero}`} disabled={i === operations.length - 1} action={deplacerOperation.bind(null, o.id, "bas")}>↓</BoutonAction>
                              <button type="button" className={petit} aria-label={`Modifier l’opération ${o.numero}`} onClick={() => setModifiee(o.id)}>Modifier</button>
                              <BoutonAction className={petit} libelle={`Supprimer l’opération ${o.numero}`} confirmation={suppression(o)} action={supprimerOperation.bind(null, o.id)}>Supprimer</BoutonAction>
                              {o.statut !== "TERMINEE" && (
                                <BoutonAction className={`${petit} col-span-2`} libelle={`${o.statut === "BLOQUEE" ? "Débloquer" : "Bloquer"} l’opération ${o.numero}`} action={bloquerOperation.bind(null, o.id, o.statut !== "BLOQUEE")}>
                                  {o.statut === "BLOQUEE" ? "Débloquer" : "Bloquer"}
                                </BoutonAction>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    )}
                    {ouverte === o.id && (
                      <tr className="bg-sky-50">
                        <td colSpan={colonnes.length} className="px-3 py-2">
                          <p className="font-medium">Pourquoi à ce moment : {o.raisons.length ? o.raisons.join(" · ") : "—"}</p>
                          <p className="text-slate-700">
                            Marge : {o.marge} · Heures réelles : {o.reelles} h · Temps perdu : {o.perdues} h
                            {o.matiere && ` · Matière : ${o.matiere}`}
                            {o.numeroPlan && ` · Plan : ${o.numeroPlan}`}
                            {o.remarques && ` · ${o.remarques}`}
                          </p>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!lectureSeule && (
        <div className={`${carte} mt-3`}>
          <p className="mb-2 font-medium">Ajouter une opération</p>
          <Formulaire key={dernierAjout} titre="Ajouter une opération" envoyer="Ajouter" action={enregistrerOperation.bind(null, projetId, null)}>
            {champsOperation({ numero: prochain, ensemble: derniere?.ensemble, piece: derniere?.piece, metierId: derniere?.metierId })}
          </Formulaire>
        </div>
      )}
    </>
  );
}
