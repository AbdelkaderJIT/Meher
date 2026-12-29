"use client";
import { Fragment, useState } from "react";
import { bouton } from "@/components/styles";
import { regrouper, resumerCases, type Case } from "@/lib/gantt";
import { texteBloquees, texteNonAffectees } from "@/lib/libelles";

export interface LigneDiagramme {
  id: number;
  numero: number;
  nom: string;
  ensemble: string;
  piece: string;
  qui: string;
  terminee: boolean;
  bloquee: boolean;
  nonAffectee: boolean;
  debut: string;
  fin: string;
  finJour: string | null;
  finCourte: string | null;
  marge: string;
  raisons: string[];
  cases: Case[];
}

// Never color alone: each kind also has its own sign and text.
const SORTES = {
  FAIT: { classe: "bg-vert text-white", signe: "✓", texte: "Terminé" },
  MARGE: { classe: "bg-marge text-encre", signe: "~", texte: "À faire, il reste de la marge" },
  CRITIQUE: { classe: "bg-orange text-encre", signe: "!", texte: "À faire, un retard décale la livraison" },
  INCONNUE: { classe: "bg-white text-encre border-2 border-bord", signe: "?", texte: "Marge inconnue (fin à confirmer)" },
  BLOQUEE: { classe: "hachures text-encre", signe: "■", texte: "Bloqué" },
} as const;

interface Props {
  jours: { cle: string; semaine: string; titreSemaine: string; long: string }[];
  /** The column of today, or of the next working day. */
  aujourdhui: string | null;
  lignes: LigneDiagramme[];
}

/** "Fin le 20 janv." for a closed group. */
function finDe(membres: LigneDiagramme[]) {
  if (membres.some((o) => !o.finJour)) return "Fin à confirmer";
  const derniere = membres.reduce((a, b) => (b.finJour! > a.finJour! ? b : a));
  return membres.every((o) => o.terminee) ? `Terminé le ${derniere.finCourte}` : `Fin le ${derniere.finCourte}`;
}

export function Diagramme({ jours, aujourdhui, lignes }: Props) {
  const groupes = regrouper(lignes, (o) => o.ensemble);
  // The first part with work left is open: that is where the eye is needed.
  const [ouverts, setOuverts] = useState<Set<string>>(() => new Set(groupes.filter((g) => g.membres.some((o) => !o.terminee)).slice(0, 1).map((g) => g.cle)));
  const [choisie, setChoisie] = useState<number | null>(null);
  const o = lignes.find((l) => l.id === choisie);
  const tous = groupes.every((g) => ouverts.has(g.cle));
  const basculer = (cle: string) => {
    const suite = new Set(ouverts);
    if (!suite.delete(cle)) suite.add(cle);
    setOuverts(suite);
  };
  const semaines = regrouper(jours, (j) => j.semaine);
  const fixe = "sticky left-0 z-10 w-72 min-w-56 max-w-72 border-r border-trait px-4 text-left xl:w-96 xl:max-w-96";
  const bord = (i: number) => `${jours[i]!.cle === aujourdhui ? "border-l-[3px] border-l-encre" : jours[i]!.semaine !== jours[i - 1]?.semaine ? "border-l border-l-trait" : ""}`;

  /** A continuous bar: the sign once where a stretch starts, the end date once where it stops. */
  const barre = (cases: Case[], i: number, hauteur: string, etiquette?: string | null) => {
    const sorte = cases[i] && SORTES[cases[i]];
    if (!sorte) return <div className={hauteur} />;
    const debut = cases[i - 1] !== cases[i];
    const fin = cases[i + 1] !== cases[i];
    const derniere = i === cases.findLastIndex(Boolean);
    return (
      <div className={`relative flex items-center justify-center text-xs font-bold ${hauteur} ${sorte.classe} ${debut ? "rounded-l" : "border-l-0"} ${fin ? "rounded-r" : "border-r-0"}`}>
        {debut && <span aria-hidden="true">{sorte.signe}</span>}
        <span className="sr-only">{sorte.texte}</span>
        {derniere && etiquette && (
          <span className={`pointer-events-none absolute z-[5] whitespace-nowrap rounded bg-white px-1 text-encre ${i > cases.length * 0.85 ? "right-full mr-1" : "left-full ml-1"}`}>{etiquette}</span>
        )}
      </div>
    );
  };

  return (
    <>
      <ul aria-label="Légende" className="mb-4 flex flex-wrap gap-x-10 gap-y-2 text-sm">
        {Object.entries(SORTES).map(([cle, s]) => (
          <li key={cle} className="flex items-center gap-3">
            <span aria-hidden="true" className={`flex h-6 w-11 items-center justify-center rounded text-xs font-bold ${s.classe}`}>{s.signe}</span>
            {s.texte}
          </li>
        ))}
      </ul>

      <section aria-label="Détail de l’opération" aria-live="polite" className="mb-4 rounded-lg border border-trait bg-white px-5 py-3 text-sm">
        {o ? (
          <>
            <p className="text-base font-bold">{o.numero} — {o.nom} <span className="font-medium text-doux">({o.piece})</span></p>
            <p>Du {o.debut} au {o.fin} · Marge : {o.marge}</p>
            <p className="font-semibold">Pourquoi à ce moment : {o.raisons.length ? o.raisons.join(" · ") : "—"}</p>
          </>
        ) : (
          <p className="text-doux">Cliquez sur une opération pour voir pourquoi elle commence à ce moment.</p>
        )}
      </section>

      <div className="relative max-h-[75vh] overflow-auto rounded-lg border border-trait bg-white">
        <table aria-label="Diagramme de Gantt" className="w-full border-separate border-spacing-0">
          <thead className="sticky top-0 z-20 bg-white">
            <tr>
              <th scope="col" rowSpan={2} className={`${fixe} border-b-2 border-b-encre bg-white py-3`}>
                <button type="button" className={bouton} onClick={() => setOuverts(new Set(tous ? [] : groupes.map((g) => g.cle)))}>
                  {tous ? "Tout fermer" : "Tout ouvrir"}
                </button>
              </th>
              {semaines.map((s) => (
                <th key={s.cle} scope="colgroup" colSpan={s.membres.length} className="border-l border-trait px-2 pt-2 text-left text-xs font-bold whitespace-nowrap">
                  {s.membres[0]!.titreSemaine}
                </th>
              ))}
            </tr>
            <tr>
              {jours.map((j, i) => (
                <th key={j.cle} scope="col" title={j.long} className={`relative h-8 min-w-6 border-b-2 border-b-encre ${bord(i)}`}>
                  <span className="sr-only">{j.long}</span>
                  {j.cle === aujourdhui && <span aria-hidden="true" className="absolute bottom-0 left-0 z-10 whitespace-nowrap rounded-t bg-encre px-2 text-xs font-bold text-white">Aujourd’hui</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groupes.map((g) => {
              const ouvert = ouverts.has(g.cle);
              const resume = resumerCases(g.membres.map((m) => m.cases), jours.length);
              return (
                <Fragment key={g.cle}>
                  <tr>
                    <th scope="row" className={`${fixe} border-b border-b-trait bg-white py-2`}>
                      <button type="button" className="flex w-full items-center gap-3 text-left" aria-expanded={ouvert} onClick={() => basculer(g.cle)}>
                        <span aria-hidden="true" className={`font-bold text-bleu ${ouvert ? "rotate-90" : ""}`}>❯</span>
                        <span>
                          <span className="block text-base font-bold">{g.nom}</span>
                          <span className="block text-xs font-medium text-doux">{finDe(g.membres)}</span>
                          {/* Blocked work has no bar: a closed group must still say it. */}
                          {g.membres.some((o) => o.bloquee) && <span className="block text-xs font-bold text-rouge">■ {texteBloquees(g.membres.filter((o) => o.bloquee).length)}</span>}
                          {g.membres.some((o) => o.nonAffectee) && <span className="block text-xs font-bold text-rouge">⚠ {texteNonAffectees(g.membres.filter((o) => o.nonAffectee).length)}</span>}
                        </span>
                      </button>
                    </th>
                    {jours.map((j, i) => (
                      <td key={j.cle} data-resume={resume[i] ?? undefined} className={`border-b border-trait p-0 ${bord(i)}`}>{barre(resume, i, "h-8")}</td>
                    ))}
                  </tr>
                  {ouvert &&
                    g.membres.map((l) => (
                      <tr key={l.id} data-numero={l.numero} className="bg-slate-50">
                        <th scope="row" className={`${fixe} border-b border-b-trait-leger py-2 pl-12 ${choisie === l.id ? "bg-bleu-pale" : "bg-slate-50"}`}>
                          <button type="button" className="block w-full text-left" title={`${l.ensemble}, ${l.piece} : ${l.nom}`} onClick={() => setChoisie(l.id)}>
                            <span className="block text-sm font-semibold">{l.numero} {l.nom}</span>
                            {l.nonAffectee ? (
                              <span className="block text-xs font-bold text-rouge">⚠ Non affectée</span>
                            ) : (
                              <span className="block text-xs font-medium text-doux">{l.qui || "Sans ouvrier"}</span>
                            )}
                          </button>
                        </th>
                        {l.bloquee ? (
                          <td colSpan={Math.max(1, jours.length)} className="border-b border-trait-leger px-2 font-bold">
                            <span className={`inline-block rounded px-3 py-1 ${SORTES.BLOQUEE.classe}`}><span className="rounded bg-white px-2">■ Bloquée</span></span>
                          </td>
                        ) : (
                          jours.map((j, i) => (
                            <td
                              key={j.cle}
                              data-sorte={l.cases[i] ?? undefined}
                              title={l.cases[i] ? `${j.long} : ${SORTES[l.cases[i]!].texte}` : undefined}
                              onClick={() => setChoisie(l.id)}
                              className={`border-b border-trait-leger p-0 ${bord(i)}`}
                            >
                              {barre(l.cases, i, "h-6", l.finCourte)}
                            </td>
                          ))
                        )}
                      </tr>
                    ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
