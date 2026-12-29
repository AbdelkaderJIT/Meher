"use client";
import { Fragment, useOptimistic, useState, useTransition } from "react";
import { appeler } from "@/components/appeler";
import { BoutonAction, Formulaire, Message } from "@/components/formulaire";
import { PoigneeGlisser } from "@/components/poignee-glisser";
import { Pastille } from "@/components/pastille";
import { bouton, cadre, carte, champ, colonne, etiquette } from "@/components/styles";
import { regrouper } from "@/lib/gantt";
import { formatNombre } from "@/lib/formats";
import { STATUTS_OPERATION, texteBloquees, texteNonAffectees, texteTerminees } from "@/lib/libelles";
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

const petit = "min-h-9 rounded-md border border-bord bg-white px-1 text-xs font-semibold hover:bg-slate-100 disabled:opacity-40";
const caseCellule = "border-b border-trait-leger px-1 py-2 align-top xl:px-3";
const TEINTES = { A_FAIRE: "gris", EN_COURS: "bleu", TERMINEE: "vert", BLOQUEE: "rouge" } as const;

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
        {o.nonAffectee && <span className="mt-0.5 block font-bold text-rouge">⚠ Non affectée</span>}
      </td>
      <td className={caseCellule}>
        <select
          aria-label={`Machine de l’opération ${o.numero}`}
          className="min-h-9 w-28 rounded-md border border-bord bg-white px-0.5 xl:w-40"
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
  const colonnes = ["N°", "Opération", "Ouvriers", "Machine", "Prévu", "Réel", "Début – fin", "Statut", ...(lectureSeule ? [] : ["Actions"])];
  // Only neighbours are grouped: the list order is the order of work, and a part can come back.
  const groupes = regrouper(operations, (o) => o.ensemble, { consecutifs: true });
  // Kept by operation, not by group, so that a moved line stays in sight.
  const [ouvertes, setOuvertes] = useState<Set<number>>(() => new Set(groupes.find((g) => g.membres.some((o) => o.statut !== "TERMINEE"))?.membres.map((o) => o.id)));
  const [dernierAvant] = useState(() => Math.max(0, ...operations.map((o) => o.id)));
  const estOuvert = (membres: LigneOperation[]) => membres.some((o) => ouvertes.has(o.id) || o.id > dernierAvant);
  const tous = groupes.every((g) => estOuvert(g.membres));
  const basculer = (membres: LigneOperation[]) => {
    const suite = new Set(ouvertes);
    const fermer = estOuvert(membres);
    for (const o of membres) {
      if (fermer) suite.delete(o.id);
      else suite.add(o.id);
    }
    setOuvertes(suite);
  };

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
        <>
          <button type="button" className={`${bouton} mb-3`} onClick={() => setOuvertes(new Set(tous ? [] : operations.map((o) => o.id)))}>
            {tous ? "Tout fermer" : "Tout ouvrir"}
          </button>
          <div className={cadre}>
            <table className="w-full border-separate border-spacing-0 text-left text-xs xl:text-sm">
              <thead>
                <tr>
                  {colonnes.map((t) => <th key={t} scope="col" className={`${colonne} px-1 text-xs xl:px-3 ${t === "Réel" ? "hidden xl:table-cell" : ""}`}>{t}</th>)}
                </tr>
              </thead>
              <tbody>
                {groupes.map((g) => {
                  const ouvert = estOuvert(g.membres);
                  return (
                    <Fragment key={g.cle}>
                      <tr>
                        <th colSpan={colonnes.length} scope="colgroup" className="border-b border-trait bg-slate-100 px-2 xl:px-3">
                          <button type="button" className="flex min-h-13 w-full items-center gap-3 text-left" aria-expanded={ouvert} onClick={() => basculer(g.membres)}>
                            <span aria-hidden="true" className={`text-bleu ${ouvert ? "rotate-90" : ""}`}>❯</span>
                            <span className="text-lg font-bold">{g.nom}</span>
                            <span className="font-medium text-doux">: {texteTerminees(g.membres.filter((o) => o.statut === "TERMINEE").length, g.membres.length)}</span>
                            {/* What needs the manager stays in sight when the part is closed. */}
                            {g.membres.some((o) => o.statut === "BLOQUEE") && <span className="text-sm font-bold text-rouge">■ {texteBloquees(g.membres.filter((o) => o.statut === "BLOQUEE").length)}</span>}
                            {g.membres.some((o) => o.nonAffectee) && <span className="text-sm font-bold text-rouge">⚠ {texteNonAffectees(g.membres.filter((o) => o.nonAffectee).length)}</span>}
                          </button>
                        </th>
                      </tr>
                      {ouvert && g.membres.map((o) => {
                        const i = operations.indexOf(o);
                        return (
                          <Fragment key={o.id}>
                    {modifiee === o.id ? (
                      <tr className="bg-jour">
                        <td colSpan={colonnes.length} className="p-3">
                          <Formulaire titre={`Modifier l’opération ${o.numero}`} action={enregistrerOperation.bind(null, projetId, o.id)} annuler={() => setModifiee(null)} apresSucces={() => setModifiee(null)}>
                            {champsOperation(o)}
                          </Formulaire>
                        </td>
                      </tr>
                    ) : (
                      <tr data-numero={o.numero} data-operation={o.id}>
                        <td className={`${caseCellule} whitespace-nowrap tabular-nums`}>
                          {!lectureSeule && <PoigneeGlisser id={o.id} numero={o.numero} placer={placerOperation} />}
                          {o.numero}
                        </td>
                        <td className={caseCellule}>
                          <button type="button" className="text-left font-bold underline underline-offset-4" aria-expanded={ouverte === o.id} onClick={() => setOuverte(ouverte === o.id ? null : o.id)}>
                            {o.nom}
                          </button>
                          <span className="block text-xs text-doux">
                            {[o.piece, metiers.find((m) => m.id === o.metierId)?.nom, o.apres.length > 0 && `après ${o.apres.join(", ")}`].filter(Boolean).join(" · ")}
                          </span>
                          {o.perdues !== "0" && <span className="block text-xs font-bold text-rouge">{o.perdues} h perdues</span>}
                        </td>
                        {lectureSeule ? (
                          <>
                            <td className={caseCellule}>{o.ouvriers.map((id) => ouvriers.find((w) => w.id === id)?.nom).join(", ") || "—"}</td>
                            <td className={caseCellule}>{machines.find((m) => m.id === o.machineId)?.nom ?? "—"}</td>
                          </>
                        ) : (
                          <Affectation o={o} ouvriers={ouvriers} machines={machines} />
                        )}
                        <td className={`${caseCellule} whitespace-nowrap tabular-nums`}>
                          {formatNombre(o.heuresPrevues)} h
                          {/* No room for a column of its own on a tablet. */}
                          {o.reelles !== "0" && <span className="block text-xs text-doux xl:hidden">réel {o.reelles} h</span>}
                        </td>
                        <td className={`${caseCellule} hidden whitespace-nowrap tabular-nums xl:table-cell`}>{o.reelles === "0" ? "" : `${o.reelles} h`}</td>
                        <td className={`${caseCellule} font-semibold tabular-nums`}>
                          {o.debut}
                          <span className="block">{o.fin}</span>
                        </td>
                        <td className={`${caseCellule} whitespace-nowrap [&>span]:px-1.5 xl:[&>span]:px-3`}>
                          <Pastille teinte={TEINTES[o.statut]}>
                            {o.statut === "BLOQUEE" && "⛔ "}
                            {STATUTS_OPERATION[o.statut]}
                          </Pastille>
                        </td>
                        {!lectureSeule && (
                          <td className={caseCellule}>
                            <div className="grid w-24 gap-1 xl:w-44 xl:grid-cols-2">
                              <BoutonAction className={petit} libelle={`Monter l’opération ${o.numero}`} disabled={i === 0} action={deplacerOperation.bind(null, o.id, "haut")}>↑</BoutonAction>
                              <BoutonAction className={petit} libelle={`Descendre l’opération ${o.numero}`} disabled={i === operations.length - 1} action={deplacerOperation.bind(null, o.id, "bas")}>↓</BoutonAction>
                              <button type="button" className={petit} aria-label={`Modifier l’opération ${o.numero}`} onClick={() => setModifiee(o.id)}>Modifier</button>
                              <BoutonAction className={petit} libelle={`Supprimer l’opération ${o.numero}`} confirmation={suppression(o)} action={supprimerOperation.bind(null, o.id)}>Supprimer</BoutonAction>
                              {o.statut !== "TERMINEE" && (
                                <BoutonAction className={`${petit} xl:col-span-2`} libelle={`${o.statut === "BLOQUEE" ? "Débloquer" : "Bloquer"} l’opération ${o.numero}`} action={bloquerOperation.bind(null, o.id, o.statut !== "BLOQUEE")}>
                                  {o.statut === "BLOQUEE" ? "Débloquer" : "Bloquer"}
                                </BoutonAction>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    )}
                    {ouverte === o.id && (
                      <tr className="bg-bleu-pale">
                        <td colSpan={colonnes.length} className="border-b border-trait px-4 py-3">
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
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {!lectureSeule && (
        <div className={`${carte} mt-4`}>
          <p className="mb-3 text-lg font-bold">Ajouter une opération</p>
          <Formulaire key={dernierAjout} titre="Ajouter une opération" envoyer="Ajouter" action={enregistrerOperation.bind(null, projetId, null)}>
            {champsOperation({ numero: prochain, ensemble: derniere?.ensemble, piece: derniere?.piece, metierId: derniere?.metierId })}
          </Formulaire>
        </div>
      )}
    </>
  );
}
