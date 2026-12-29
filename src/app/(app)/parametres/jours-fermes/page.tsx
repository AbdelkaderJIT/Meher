import type { Metadata } from "next";
import { Element } from "@/components/element";
import { Formulaire } from "@/components/formulaire";
import { Rubrique } from "@/components/rubrique";
import { champ, etiquette } from "@/components/styles";
import { depuisBase, formatJour } from "@/lib/dates";
import { db } from "@/lib/db";
import { exigerUtilisateur } from "@/lib/session";
import { ajouterJourFerme, supprimerJourFerme } from "../actions";

export const metadata: Metadata = { title: "Jours fermés" };

export default async function PageJoursFermes() {
  await exigerUtilisateur();
  const jours = await db().jourFerme.findMany({ orderBy: { date: "asc" } });
  return (
    <Rubrique
      titre="Jours fermés"
      aide="Tout l’atelier est fermé. Les jours non ouvrés (week-end) sont déjà exclus."
      vide="Aucun jour fermé"
      nombre={jours.length}
      ajout={
        <Formulaire titre="Ajouter un jour fermé" envoyer="Ajouter" vider action={ajouterJourFerme}>
          <label className={etiquette}>Date<input type="date" name="date" required className={champ} /></label>
          <label className={etiquette}>Motif<input name="motif" placeholder="Raison, ex. jour férié" maxLength={200} className={champ} /></label>
        </Formulaire>
      }
    >
      {jours.map((j) => {
        const date = depuisBase(j.date);
        return <Element key={date} nom={formatJour(date)} details={j.motif} supprimer={supprimerJourFerme.bind(null, date)} confirmation={`Supprimer le jour fermé du ${formatJour(date)} ?`} />;
      })}
    </Rubrique>
  );
}
