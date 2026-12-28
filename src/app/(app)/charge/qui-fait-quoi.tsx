import type { quiFaitQuoi } from "@/lib/charge";
import { formatJour, formatJourLong } from "@/lib/dates";
import { formatNombre } from "@/lib/formats";

export function QuiFaitQuoi({ tableau, court }: { tableau: ReturnType<typeof quiFaitQuoi>; court: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
      <table aria-label="Qui fait quoi" className="w-full border-collapse text-left text-sm">
        <thead className="bg-slate-200">
          <tr>
            <th scope="col" className="sticky left-0 z-10 bg-slate-200 px-2 py-2 font-semibold">Ouvrier</th>
            {tableau.jours.map((j) => (
              <th key={j.date} scope="col" className={`px-2 py-2 align-top font-semibold ${court ? "min-w-28" : "min-w-44"}`}>
                <span title={formatJourLong(j.date)}>
                  {formatJourLong(j.date).split(" ")[0]} {formatJour(j.date).slice(0, 5)}
                </span>
                {j.ferme !== null && <span className="block text-xs font-normal">{j.ferme ? `Fermé : ${j.ferme}` : "Fermé"}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tableau.lignes.map((l) => (
            <tr key={l.id} className="border-t border-slate-200 align-top">
              <th scope="row" className="sticky left-0 z-10 bg-white px-2 py-1.5 font-medium">
                {l.nom}
                <span className="block text-xs font-normal text-slate-600">{l.metier}</span>
              </th>
              {l.jours.map((j, i) => (
                <td key={j.date} className={`px-2 py-1.5 ${tableau.jours[i]!.ferme !== null || j.absence ? "bg-slate-100" : ""}`}>
                  {j.absence && <p className="font-medium text-slate-700">Absent : {j.absence}</p>}
                  {j.travaux.map((t) => (
                    <p key={t.operationId} className="mb-1">
                      <span className="whitespace-nowrap font-medium">{t.projet}</span>{" "}
                      {court ? `op. ${t.numero}` : `${t.numero} ${t.nom}`}{" "}
                      <span className="whitespace-nowrap tabular-nums">· {formatNombre(t.heures)} h</span>
                      {t.perdues > 0 && <span className="block text-xs text-red-800">dont {formatNombre(t.perdues)} h perdues</span>}
                    </p>
                  ))}
                  {!j.absence && !j.travaux.length && <span className="text-slate-500">—</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
