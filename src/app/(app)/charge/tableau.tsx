import { cadre, colonne } from "@/components/styles";
import type { LigneCharge, tableauCharge } from "@/lib/charge";
import { formatJour, formatJourAbrege } from "@/lib/dates";
import { formatNombre } from "@/lib/formats";

const cellule = "border-b border-trait-leger px-2 py-2 align-middle 2xl:px-3";

// The percentage is always written: the bar and the color only help to spot it.
function Case({ heures, disponibles }: LigneCharge["semaines"][number]) {
  const pourcent = disponibles ? Math.round((heures * 100) / disponibles) : null;
  if (heures === 0) return <td className={`${cellule} text-sm text-bord`}>{disponibles === 0 ? "0 h disponible" : disponibles === null ? "—" : "Libre"}</td>;
  const complet = pourcent !== null && pourcent >= 100;
  return (
    <td className={`${cellule} ${complet ? "bg-orange-pale" : ""}`}>
      {/* The hours come first in the page, the percentage first on screen. */}
      <span className="flex flex-col">
        <span className={pourcent === null ? "order-1 text-xl font-bold whitespace-nowrap" : "order-3 text-xs whitespace-nowrap"}>{formatNombre(heures)} h</span>
        {disponibles !== null && (
          <span className="order-1 whitespace-nowrap">
            {pourcent === null ? (
              <span className="text-xs">0 h disponible</span>
            ) : (
              <>
                <span className="text-xl font-bold">{pourcent > 100 && "⚠ "}{pourcent} %</span> <span className="text-xs text-doux">de {formatNombre(disponibles)} h</span>
              </>
            )}
          </span>
        )}
        {pourcent !== null && (
          <span aria-hidden="true" className="order-2 my-1 block h-3 rounded-full bg-trait-leger">
            <span className={`block h-full rounded-full ${complet ? "bg-orange" : "bg-barre"}`} style={{ width: `${Math.min(pourcent, 100)}%` }} />
          </span>
        )}
      </span>
    </td>
  );
}

export function Tableau({ charge, heuresParSemaine }: { charge: ReturnType<typeof tableauCharge>; heuresParSemaine: number }) {
  const groupes: [string, LigneCharge[]][] = [
    ["Ouvriers", charge.ouvriers],
    ["Total par métier", charge.metiers],
    ["Machines", charge.machines],
    ["Sans ouvrier affecté", charge.nonAffectes],
  ];
  const fixe = "sticky left-0 z-10 border-b border-trait-leger bg-white px-4 py-2 text-left";
  return (
    <>
      <ul aria-label="Légende" className="mb-4 flex flex-wrap items-center gap-x-10 gap-y-2 text-sm">
        <li className="flex items-center gap-3"><span aria-hidden="true" className="h-6 w-11 rounded bg-barre" />Occupé</li>
        <li className="flex items-center gap-3"><span aria-hidden="true" className="h-6 w-11 rounded bg-orange" />Complet : plus de temps libre</li>
        <li>100 % = {formatNombre(heuresParSemaine)} h par semaine</li>
      </ul>
      <div className={cadre}>
        <table aria-label="Tableau de charge" className="w-full border-separate border-spacing-0 text-left tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={`${colonne} sticky left-0 z-10 bg-white`}>Ouvrier ou machine</th>
              <th scope="col" className={colonne}>Métier</th>
              <th scope="col" className={colonne}>Total</th>
              {charge.semaines.map((s) => (
                <th key={s} scope="col" className={`${colonne} min-w-28 px-2 text-encre 2xl:min-w-32 2xl:px-3`}>
                  <span aria-hidden="true" title={`Semaine du ${formatJour(s)}`} className="font-bold whitespace-nowrap">{formatJourAbrege(s)}</span>
                  <span className="sr-only">Semaine du {formatJour(s)}</span>
                </th>
              ))}
            </tr>
          </thead>
          {groupes
            .filter(([, lignes]) => lignes.length)
            .map(([titre, lignes]) => (
              <tbody key={titre}>
                <tr>
                  <th scope="colgroup" colSpan={3 + charge.semaines.length} className="border-b border-trait bg-slate-100 px-4 py-2 text-left text-lg font-bold">
                    <span className="sticky left-4">{titre}</span>
                  </th>
                </tr>
                {lignes.map((l) => (
                  <tr key={l.id}>
                    <th scope="row" className={`${fixe} text-lg font-bold`}>{l.nom}</th>
                    <td className={`${cellule} text-sm text-doux`}>{l.detail}</td>
                    <td className={`${cellule} font-bold whitespace-nowrap`}>{formatNombre(l.total)} h</td>
                    {l.semaines.map((s, i) => <Case key={charge.semaines[i]} {...s} />)}
                  </tr>
                ))}
              </tbody>
            ))}
        </table>
      </div>
    </>
  );
}
