"use client";
import { useState } from "react";
import type { Case } from "@/lib/gantt";

export interface LigneDiagramme {
  id: number;
  numero: number;
  nom: string;
  groupe: string;
  bloquee: boolean;
  debut: string;
  fin: string;
  marge: string;
  raisons: string[];
  cases: Case[];
}

// Never color alone: each kind also has its own sign and text.
const SORTES = {
  FAIT: { classe: "bg-green-700 text-white", signe: "✓", texte: "Terminé ou déjà fait" },
  CRITIQUE: { classe: "bg-orange-500 text-slate-900", signe: "!", texte: "Sans marge (critique)" },
  MARGE: { classe: "bg-blue-600 text-white", signe: "~", texte: "Avec de la marge" },
  INCONNUE: { classe: "bg-white text-slate-900 ring-2 ring-inset ring-slate-500", signe: "?", texte: "Marge inconnue (fin à confirmer)" },
  BLOQUEE: { classe: "bg-slate-400 text-slate-900", signe: "■", texte: "Bloquée" },
} as const;

interface Props {
  jours: { cle: string; court: string; long: string }[];
  lignes: LigneDiagramme[];
}

export function Diagramme({ jours, lignes }: Props) {
  const [choisie, setChoisie] = useState<number | null>(null);
  const o = lignes.find((l) => l.id === choisie);
  const fixe = "sticky left-0 z-10 border-r border-slate-300 px-2 py-1 text-left";
  return (
    <>
      <ul aria-label="Légende" className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {Object.entries(SORTES).map(([cle, s]) => (
          <li key={cle} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center text-xs font-bold ${s.classe}`}>{s.signe}</span>
            {s.texte}
          </li>
        ))}
      </ul>

      <section aria-label="Détail de l’opération" aria-live="polite" className="mb-3 rounded-lg border border-slate-300 bg-sky-50 px-3 py-2 text-sm">
        {o ? (
          <>
            <p className="font-semibold">{o.numero} — {o.nom}</p>
            <p>Du {o.debut} au {o.fin} · Marge : {o.marge}</p>
            <p className="font-medium">Pourquoi à ce moment : {o.raisons.length ? o.raisons.join(" · ") : "—"}</p>
          </>
        ) : (
          <p className="text-slate-600">Cliquez sur une opération pour voir pourquoi elle commence à ce moment.</p>
        )}
      </section>

      <div className="max-h-[70vh] overflow-auto rounded-lg border border-slate-300 bg-white">
        <table className="border-collapse text-xs">
          <thead className="sticky top-0 z-20 bg-slate-200">
            <tr>
              <th scope="col" className={`${fixe} bg-slate-200`}>Opération</th>
              {jours.map((j) => (
                <th key={j.cle} scope="col" title={j.long} className="h-14 min-w-6 border-l border-slate-300 px-0.5 font-medium">
                  <span className="inline-block rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">{j.court}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lignes.map((l, i) => (
              <tr key={l.id} data-numero={l.numero} className={`border-t ${l.groupe === lignes[i - 1]?.groupe ? "border-slate-200" : "border-slate-500"}`}>
                <th scope="row" className={`${fixe} w-64 min-w-48 max-w-64 bg-white font-normal ${choisie === l.id ? "bg-sky-100" : ""}`}>
                  <button type="button" className="block w-full truncate text-left underline-offset-4 hover:underline" title={`${l.groupe} : ${l.nom}`} onClick={() => setChoisie(l.id)}>
                    <span className="font-semibold tabular-nums">{l.numero}</span> {l.nom}
                  </button>
                </th>
                {l.bloquee ? (
                  <td colSpan={Math.max(1, jours.length)} className={`px-2 font-semibold ${SORTES.BLOQUEE.classe}`}>■ Bloquée</td>
                ) : (
                  jours.map((j, k) => {
                    const sorte = l.cases[k] && SORTES[l.cases[k]];
                    return (
                      <td
                        key={j.cle}
                        data-sorte={l.cases[k] ?? undefined}
                        title={sorte ? `${j.long} : ${sorte.texte}` : undefined}
                        onClick={() => setChoisie(l.id)}
                        className={`h-6 border-l border-slate-200 text-center font-bold ${sorte ? sorte.classe : ""}`}
                      >
                        {sorte && <><span aria-hidden="true">{sorte.signe}</span><span className="sr-only">{sorte.texte}</span></>}
                      </td>
                    );
                  })
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
