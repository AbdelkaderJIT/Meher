import type { Metadata } from "next";
import Link from "next/link";
import { bouton, cadre, colonne, titreSection } from "@/components/styles";
import { aujourdhui, depuisBase, formatJour } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatNombre } from "@/lib/formats";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Paramètres" };

const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

/** "Du lundi au vendredi" for days in a row, the list of days otherwise. */
function semaine(jours: number[]) {
  const tries = jours.toSorted((a, b) => a - b);
  const suite = tries.every((j, i) => i === 0 || j === tries[i - 1]! + 1);
  if (suite && tries.length > 2) return `Du ${JOURS[tries[0]! - 1]} au ${JOURS[tries.at(-1)! - 1]}`;
  const noms = tries.map((j) => JOURS[j - 1]!).join(", ");
  return noms.charAt(0).toUpperCase() + noms.slice(1);
}

function Section({ titre, lien, bouton: texte, avant, children }: { titre: string; lien: string; bouton: string; avant?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={titre} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={titreSection}>{titre}</h2>
        <div className="flex flex-wrap gap-2">
          {avant}
          <Link href={lien} className={bouton}>{texte}</Link>
        </div>
      </div>
      {children}
    </section>
  );
}

const Liste = ({ elements, vide }: { elements: [number | string, string][]; vide: string }) => (
  <ul className="border-t-2 border-encre">
    {elements.map(([cle, texte]) => <li key={cle} className="border-b border-trait py-3">{texte}</li>)}
    {!elements.length && <li className="border-b border-trait py-3 text-doux">{vide}</li>}
  </ul>
);

export default async function PageVueDEnsemble() {
  await exigerUtilisateur();
  const jour = aujourdhui();
  const [parametres, ouvriers, machines, fermes, modeles] = await Promise.all([
    db().parametres.findUniqueOrThrow({ where: { id: 1 } }),
    db().ouvrier.findMany({ where: { actif: true }, orderBy: [{ metier: { ordre: "asc" } }, { nom: "asc" }], include: { metier: true, indisponibilites: { orderBy: { debut: "asc" } } } }),
    db().machine.findMany({ where: { actif: true }, orderBy: { nom: "asc" } }),
    db().jourFerme.findMany({ orderBy: { date: "asc" } }),
    db().modele.findMany({ where: { actif: true }, orderBy: { nom: "asc" }, include: { _count: { select: { operations: true } } } }),
  ]);
  /** The absence going on, or the next one. */
  const absence = (liste: { debut: Date; fin: Date }[]) => {
    const prochaine = liste.find((i) => depuisBase(i.fin) >= jour);
    if (!prochaine) return "Aucune";
    const [debut, fin] = [depuisBase(prochaine.debut), depuisBase(prochaine.fin)];
    return debut === fin ? `Le ${formatJour(debut)}` : `Du ${formatJour(debut)} au ${formatJour(fin)}`;
  };
  const heures = Number(parametres.heuresParJour);

  return (
    <div className="flex flex-wrap items-start gap-x-14 gap-y-10">
      <div className="min-w-0 flex-[999_1_36rem]">
        <Section titre="Ouvriers" lien="/parametres/ouvriers" bouton="+ Ouvrier" avant={<Link href="/parametres/absences" className={bouton}>+ Absence prévue</Link>}>
          <div className={cadre}>
            <table aria-label="Ouvriers" className="w-full border-separate border-spacing-0 text-left [&_tbody_tr:last-child>*]:border-b-0">
              <thead>
                <tr>{["Nom", "Métier", "Absence prévue"].map((t) => <th key={t} scope="col" className={colonne}>{t}</th>)}</tr>
              </thead>
              <tbody>
                {ouvriers.map((o) => (
                  <tr key={o.id}>
                    <th scope="row" className="border-b border-trait-leger px-4 py-3 text-lg font-bold">{o.nom}</th>
                    <td className="border-b border-trait-leger px-4 py-3">{o.metier.nom}</td>
                    <td className="border-b border-trait-leger px-4 py-3">{absence(o.indisponibilites)}</td>
                  </tr>
                ))}
                {!ouvriers.length && (
                  <tr><td colSpan={3} className="px-4 py-3 text-doux">Aucun ouvrier</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Section>
      </div>

      <div className="min-w-0 flex-[1_1_22rem] space-y-10">
        <Section titre="Horaires" lien="/parametres/general" bouton="Modifier">
          <Liste
            vide=""
            elements={[
              ["heures", `${formatNombre(heures)} heure${heures > 1 ? "s" : ""} par jour`],
              ["jours", semaine(parametres.joursOuvres)],
              ["absences", `Absences imprévues : ${formatNombre(Math.round(Number(parametres.tauxAbsence) * 10_000) / 100)} %`],
            ]}
          />
        </Section>
        <Section titre="Jours fermés" lien="/parametres/jours-fermes" bouton="+ Jour fermé">
          <Liste vide="Aucun jour fermé à venir" elements={fermes.filter((f) => depuisBase(f.date) >= jour).map((f) => [depuisBase(f.date), `${formatJour(depuisBase(f.date))}${f.motif ? ` : ${f.motif}` : ""}`])} />
        </Section>
        <Section titre="Machines" lien="/parametres/machines" bouton="+ Machine">
          <Liste vide="Aucune machine" elements={machines.map((m) => [m.id, m.nom])} />
        </Section>
        <Section titre="Modèles" lien="/parametres/modeles" bouton="+ Modèle">
          <Liste vide="Aucun modèle" elements={modeles.map((m) => [m.id, `${m.nom}, ${m._count.operations} opération${m._count.operations > 1 ? "s" : ""}`])} />
        </Section>
      </div>
    </div>
  );
}
