import { cadre, colonne } from "@/components/styles";
import { etiquettesProjets, type quiFaitQuoi } from "@/lib/charge";
import { formatJour, formatJourLong } from "@/lib/dates";
import { formatNombre } from "@/lib/formats";

const TEINTES = ["bg-bleu-pale text-bleu-fonce", "bg-rouge-pale text-rouge-fonce", "bg-vert-pale text-vert-fonce", "bg-orange-pale text-encre", "bg-slate-200 text-slate-700"];
const PERIODE = { jour: "ce jour", semaine: "toute la semaine", mois: "tout le mois" };

interface Props {
  tableau: ReturnType<typeof quiFaitQuoi>;
  periode: keyof typeof PERIODE;
  projets: { numero: string; urgent: boolean }[];
  aujourdhui: string;
}

export function QuiFaitQuoi({ tableau, periode, projets, aujourdhui }: Props) {
  const court = periode === "mois";
  const etiquettes = etiquettesProjets(projets.map((p) => p.numero));
  const puce = (numero: string) => {
    const i = projets.findIndex((p) => p.numero === numero);
    return (
      <span className={`shrink-0 rounded px-2 font-bold whitespace-nowrap ${TEINTES[i % TEINTES.length]}`}>
        <span aria-hidden="true">{etiquettes[i]}</span>
        <span className="sr-only">{numero}</span>
      </span>
    );
  };
  // Who has nothing at all over the period is named below instead of taking an empty row.
  const libre = (l: (typeof tableau.lignes)[number]) => l.jours.every((j) => !j.travaux.length && !j.absence);
  const libres = tableau.lignes.filter(libre);
  const presents = tableau.lignes.filter((l) => !libre(l));
  const affiches = projets.filter((p) => presents.some((l) => l.jours.some((j) => j.travaux.some((t) => t.projet === p.numero))));

  return (
    <div className="space-y-4">
      {affiches.length > 0 && (
        <ul aria-label="Projets affichés" className="flex flex-wrap gap-x-10 gap-y-2 text-sm">
          {affiches.map((p) => (
            <li key={p.numero} className="flex items-center gap-3">
              {puce(p.numero)}
              <span aria-hidden="true">Projet {p.numero}{p.urgent && ", urgent"}</span>
            </li>
          ))}
        </ul>
      )}
      <div className={cadre}>
        <table aria-label="Qui fait quoi" className="w-full border-separate border-spacing-0 text-left text-sm">
          <thead>
            <tr>
              <th scope="col" className={`${colonne} sticky left-0 z-10 bg-white`}>Ouvrier</th>
              {tableau.jours.map((j) => {
                const nom = formatJourLong(j.date).split(" ")[0]!;
                return (
                  <th key={j.date} scope="col" className={`${colonne} border-l border-l-trait-leger text-encre ${court ? "min-w-28 xl:min-w-32" : "min-w-32 xl:min-w-48"} ${j.date === aujourdhui ? "bg-jour" : ""}`}>
                    <span aria-hidden="true" title={formatJourLong(j.date)} className="text-base font-bold first-letter:uppercase">
                      {nom.charAt(0).toUpperCase() + nom.slice(1)} {Number(j.date.slice(8))}
                    </span>
                    <span className="sr-only">{nom} {formatJour(j.date).slice(0, 5)}</span>
                    {j.ferme !== null && <span className="block text-xs font-medium">{j.ferme ? `Fermé : ${j.ferme}` : "Fermé"}</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {presents.map((l) => (
              <tr key={l.id} className="align-top">
                <th scope="row" className="sticky left-0 z-10 border-b border-trait bg-white px-4 py-3 text-base font-bold">
                  {l.nom}
                  <span className="block text-xs font-medium text-doux">{l.metier}</span>
                </th>
                {l.jours.map((j, i) => (
                  <td key={j.date} className={`border-b border-l border-b-trait border-l-trait-leger px-3 py-3 ${tableau.jours[i]!.ferme !== null || j.absence ? "bg-slate-200" : j.date === aujourdhui ? "bg-jour" : ""}`}>
                    <div className="space-y-2">
                      {j.absence && <p className="font-bold">Absent : {j.absence}</p>}
                      {j.travaux.map((t) => (
                        <p key={t.operationId} className="flex items-start gap-2">
                          {puce(t.projet)}
                          <span>
                            {court ? `op. ${t.numero}` : `${t.numero} ${t.nom}`} <span className="whitespace-nowrap tabular-nums">· {formatNombre(t.heures)} h</span>
                            {t.perdues > 0 && <span className="block text-xs font-bold text-rouge">dont {formatNombre(t.perdues)} h perdues</span>}
                          </span>
                        </p>
                      ))}
                      {!j.absence && !j.travaux.length && <span className="text-bord">Libre</span>}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {libres.length > 0 && (
        <p>
          <strong>Libres {PERIODE[periode]} :</strong> {libres.map((l) => l.nom).join(", ")}
        </p>
      )}
    </div>
  );
}
