"use client";
import { Fragment, useState } from "react";
import { BoutonAction, Formulaire } from "@/components/formulaire";
import { PoigneeGlisser } from "@/components/poignee-glisser";
import { carte, champ, etiquette } from "@/components/styles";
import { formatNombre } from "@/lib/formats";
import { actualiserTemps, deplacerOperation, enregistrerOperation, placerOperation, supprimerOperation } from "../actions";

interface Choix {
  id: number;
  nom: string;
  actif: boolean;
}
interface Ligne {
  id: number;
  numero: number;
  ensemble: string;
  piece: string;
  nom: string;
  metierId: number;
  heuresPrevues: number;
  apres: number[];
  machineId: number | null;
  matiere: string;
  /** Average real hours on delivered projects. */
  reel: { heures: number; projets: number } | null;
}
interface Props {
  modeleId: number;
  operations: Ligne[];
  metiers: Choix[];
  machines: Choix[];
}

const petit = "rounded-md border border-slate-400 bg-white px-2.5 py-1.5 text-sm hover:bg-slate-100 disabled:opacity-40";

export function Operations({ modeleId, operations, metiers, machines }: Props) {
  const [enCours, setEnCours] = useState<number | null>(null);
  const prochain = Math.max(0, ...operations.map((o) => o.numero)) + 10;
  const derniere = operations.at(-1);
  // Changes after every addition, wherever the new number falls.
  const dernierAjout = Math.max(0, ...operations.map((o) => o.id));
  const nom = (liste: Choix[], id: number | null) => liste.find((c) => c.id === id)?.nom ?? "";

  // Active choices, plus the current one: editing must not change it silently.
  const champsOperation = (o: Partial<Ligne>) => (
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
    </>
  );

  const suppression = (o: Ligne) => {
    const suivantes = operations.filter((x) => x.apres.includes(o.numero)).map((x) => x.numero);
    const attente = suivantes.length ? ` Elle ne sera plus attendue par : ${suivantes.join(", ")}.` : "";
    return `Supprimer l’opération ${o.numero} « ${o.nom} » ?${attente}`;
  };

  return (
    <>
      <datalist id="ensembles">{[...new Set(operations.map((o) => o.ensemble))].map((e) => <option key={e} value={e} />)}</datalist>
      <datalist id="pieces">{[...new Set(operations.map((o) => o.piece))].map((p) => <option key={p} value={p} />)}</datalist>

      {operations.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-200">
              <tr>
                {["N°", "Opération", "Métier", "Heures", "Après", "Machine", "Matière", "Actions"].map((t) => <th key={t} scope="col" className="px-1.5 py-2 font-semibold xl:px-2">{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {operations.map((o, i) => {
                const avant = operations[i - 1];
                return (
                  <Fragment key={o.id}>
                    {(avant?.ensemble !== o.ensemble || avant.piece !== o.piece) && (
                      <tr className="border-t border-slate-300 bg-slate-100">
                        <th colSpan={8} scope="colgroup" className="px-1.5 py-1.5 xl:px-2 font-semibold">{o.ensemble} — {o.piece}</th>
                      </tr>
                    )}
                    {enCours === o.id ? (
                      <tr className="border-t border-slate-200 bg-amber-50">
                        <td colSpan={8} className="p-3">
                          <Formulaire titre={`Modifier l’opération ${o.numero}`} action={enregistrerOperation.bind(null, modeleId, o.id)} annuler={() => setEnCours(null)} apresSucces={() => setEnCours(null)}>
                            {champsOperation(o)}
                          </Formulaire>
                        </td>
                      </tr>
                    ) : (
                      <tr data-numero={o.numero} data-operation={o.id} className="border-t border-slate-200">
                        <td className="px-1.5 py-1.5 xl:px-2 tabular-nums whitespace-nowrap">
                          <PoigneeGlisser id={o.id} numero={o.numero} placer={placerOperation} />
                          {o.numero}
                        </td>
                        <td className="px-1.5 py-1.5 xl:px-2 xl:min-w-56">{o.nom}</td>
                        <td className="px-1.5 py-1.5 xl:px-2">{nom(metiers, o.metierId)}</td>
                        <td className="px-1.5 py-1.5 xl:px-2 tabular-nums">
                          {formatNombre(o.heuresPrevues)}
                          {o.reel && (
                            <span className="block w-14 text-xs leading-tight text-slate-600">
                              réel moyen : {formatNombre(o.reel.heures)} ({o.reel.projets} projet{o.reel.projets > 1 ? "s" : ""})
                            </span>
                          )}
                          {o.reel && o.reel.heures !== o.heuresPrevues && (
                            <BoutonAction
                              className="mt-1 rounded-md border border-slate-400 bg-white px-1 py-0.5 text-xs hover:bg-slate-100 disabled:opacity-40"
                              libelle={`Mettre à jour le temps de l’opération ${o.numero}`}
                              confirmation={`Remplacer ${formatNombre(o.heuresPrevues)} h par ${formatNombre(o.reel.heures)} h pour l’opération ${o.numero} ?`}
                              action={actualiserTemps.bind(null, o.id)}
                            >
                              Utiliser
                            </BoutonAction>
                          )}
                        </td>
                        <td className="px-1.5 py-1.5 xl:px-2 tabular-nums">{o.apres.join(", ")}</td>
                        <td className="px-1.5 py-1.5 xl:px-2">{nom(machines, o.machineId)}</td>
                        <td className="px-1.5 py-1.5 xl:px-2">{o.matiere}</td>
                        <td className="px-1.5 py-1 xl:px-2">
                          <div className="grid w-44 grid-cols-2 gap-1 xl:flex xl:w-auto">
                            <BoutonAction className={petit} libelle={`Monter l’opération ${o.numero}`} disabled={i === 0} action={deplacerOperation.bind(null, o.id, "haut")}>↑</BoutonAction>
                            <BoutonAction className={petit} libelle={`Descendre l’opération ${o.numero}`} disabled={i === operations.length - 1} action={deplacerOperation.bind(null, o.id, "bas")}>↓</BoutonAction>
                            <button type="button" className={petit} aria-label={`Modifier l’opération ${o.numero}`} onClick={() => setEnCours(o.id)}>Modifier</button>
                            <BoutonAction className={petit} libelle={`Supprimer l’opération ${o.numero}`} confirmation={suppression(o)} action={supprimerOperation.bind(null, o.id)}>Supprimer</BoutonAction>
                          </div>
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

      <div className={`${carte} mt-3`}>
        <p className="mb-2 font-medium">Ajouter une opération</p>
        {/* A new key empties the fields; ensemble, pièce, métier and machine are proposed again. */}
        <Formulaire key={dernierAjout} titre="Ajouter une opération" envoyer="Ajouter" action={enregistrerOperation.bind(null, modeleId, null)}>
          {champsOperation({ numero: prochain, ensemble: derniere?.ensemble, piece: derniere?.piece, metierId: derniere?.metierId })}
        </Formulaire>
      </div>
    </>
  );
}
