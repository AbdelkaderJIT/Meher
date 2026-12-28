import type { LigneCharge, tableauCharge } from "@/lib/charge";
import { formatJour } from "@/lib/dates";
import { formatNombre } from "@/lib/formats";

// The percentage is always written: the color only helps to spot it.
const teinte = (pourcent: number) => (pourcent > 100 ? "bg-red-200 font-semibold" : pourcent > 80 ? "bg-orange-300" : pourcent > 50 ? "bg-orange-200" : pourcent > 0 ? "bg-orange-50" : "");

function Case({ heures, disponibles }: LigneCharge["semaines"][number]) {
  const pourcent = disponibles ? Math.round((heures * 100) / disponibles) : null;
  if (heures === 0) return <td className="px-2 py-1.5 text-slate-500">{disponibles === 0 ? "0 h disponible" : "—"}</td>;
  return (
    <td className={`px-2 py-1.5 ${pourcent === null ? "" : teinte(pourcent)}`}>
      {formatNombre(heures)} h
      {disponibles !== null && (
        <span className="block whitespace-nowrap text-xs">
          {pourcent === null ? "0 h disponible" : `${pourcent > 100 ? "⚠ " : ""}${pourcent} % de ${formatNombre(disponibles)} h`}
        </span>
      )}
    </td>
  );
}

export function Tableau({ charge }: { charge: ReturnType<typeof tableauCharge> }) {
  const groupes: [string, LigneCharge[]][] = [
    ["Ouvriers", charge.ouvriers],
    ["Total par métier", charge.metiers],
    ["Machines", charge.machines],
    ["Sans ouvrier affecté", charge.nonAffectes],
  ];
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
      <table aria-label="Tableau de charge" className="w-full border-collapse text-left text-sm tabular-nums">
        <thead className="bg-slate-200">
          <tr>
            <th scope="col" className="sticky left-0 z-10 bg-slate-200 px-2 py-2 font-semibold">Ouvrier ou machine</th>
            <th scope="col" className="px-2 py-2 font-semibold">Métier</th>
            <th scope="col" className="px-2 py-2 font-semibold">Total</th>
            {charge.semaines.map((s) => (
              <th key={s} scope="col" className="min-w-28 px-2 py-2 font-semibold">
                Semaine du {formatJour(s)}
              </th>
            ))}
          </tr>
        </thead>
        {groupes
          .filter(([, lignes]) => lignes.length)
          .map(([titre, lignes]) => (
            <tbody key={titre}>
              <tr className="bg-slate-100">
                <th scope="colgroup" colSpan={3 + charge.semaines.length} className="px-2 py-1 font-semibold">
                  <span className="sticky left-2">{titre}</span>
                </th>
              </tr>
              {lignes.map((l) => (
                <tr key={l.id} className="border-t border-slate-200">
                  <th scope="row" className="sticky left-0 z-10 bg-white px-2 py-1.5 font-medium">{l.nom}</th>
                  <td className="px-2 py-1.5">{l.detail}</td>
                  <td className="px-2 py-1.5 font-semibold">{formatNombre(l.total)} h</td>
                  {l.semaines.map((s, i) => <Case key={charge.semaines[i]} {...s} />)}
                </tr>
              ))}
            </tbody>
          ))}
      </table>
    </div>
  );
}
