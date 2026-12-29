import type { Metadata } from "next";
import { Element } from "@/components/element";
import { Formulaire } from "@/components/formulaire";
import { Rubrique } from "@/components/rubrique";
import { champ, etiquette } from "@/components/styles";
import { depuisBase, formatJour } from "@/lib/dates";
import { db } from "@/lib/db";
import { exigerUtilisateur } from "@/lib/session";
import { ajouterIndisponibilite, supprimerIndisponibilite } from "../actions";

export const metadata: Metadata = { title: "Congés et absences" };

export default async function PageAbsences() {
  await exigerUtilisateur();
  const [absences, ouvriers, machines] = await Promise.all([
    db().indisponibilite.findMany({ orderBy: [{ debut: "desc" }, { id: "desc" }], include: { ouvrier: true, machine: true } }),
    db().ouvrier.findMany({ where: { actif: true }, orderBy: { nom: "asc" } }),
    db().machine.findMany({ where: { actif: true }, orderBy: { nom: "asc" } }),
  ]);
  return (
    <Rubrique
      titre="Congés et absences"
      aide="Absences connues d’avance et entretiens de machines. Les deux dates sont comprises. Ce n’est pas du temps perdu."
      vide="Aucune absence enregistrée"
      nombre={absences.length}
      ajout={
        <Formulaire titre="Ajouter une absence" envoyer="Ajouter" vider action={ajouterIndisponibilite}>
          <label className={etiquette}>
            Ouvrier ou machine
            <select name="cible" required defaultValue="" className={champ}>
              <option value="" disabled>Choisir qui est absent…</option>
              <optgroup label="Ouvriers">{ouvriers.map((o) => <option key={o.id} value={`ouvrier:${o.id}`}>{o.nom}</option>)}</optgroup>
              <optgroup label="Machines">{machines.map((m) => <option key={m.id} value={`machine:${m.id}`}>{m.nom}</option>)}</optgroup>
            </select>
          </label>
          <label className={etiquette}>Du<input type="date" name="debut" required className={champ} /></label>
          <label className={etiquette}>Au<input type="date" name="fin" required className={champ} /></label>
          <label className={etiquette}>Motif<input name="motif" placeholder="Raison, ex. congé" maxLength={200} className={champ} /></label>
        </Formulaire>
      }
    >
      {absences.map((a) => {
        const nom = a.ouvrier?.nom ?? a.machine!.nom;
        const periode = `du ${formatJour(depuisBase(a.debut))} au ${formatJour(depuisBase(a.fin))}`;
        return (
          <Element key={a.id} nom={nom} details={`${periode}${a.motif ? ` · ${a.motif}` : ""}`} supprimer={supprimerIndisponibilite.bind(null, a.id)} confirmation={`Supprimer l’absence de « ${nom} » ${periode} ?`} />
        );
      })}
    </Rubrique>
  );
}
