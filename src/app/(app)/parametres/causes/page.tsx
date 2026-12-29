import type { Metadata } from "next";
import { ChampNom } from "@/components/champ-nom";
import { Element } from "@/components/element";
import { Formulaire } from "@/components/formulaire";
import { Rubrique } from "@/components/rubrique";
import { db } from "@/lib/db";
import { exigerUtilisateur } from "@/lib/session";
import { activerCause, enregistrerCause, supprimerCause } from "../actions";

export const metadata: Metadata = { title: "Causes de temps perdu" };

export default async function PageCauses() {
  await exigerUtilisateur();
  const causes = await db().causeTempsPerdu.findMany({ orderBy: [{ actif: "desc" }, { ordre: "asc" }] });
  return (
    <Rubrique
      titre="Causes de temps perdu"
      aide="Elles sont proposées quand vous saisissez des heures perdues."
      vide="Aucune cause"
      nombre={causes.length}
      ajout={<Formulaire titre="Ajouter une cause" envoyer="Ajouter" vider action={enregistrerCause.bind(null, null)}><ChampNom aide="Cause d’un arrêt" /></Formulaire>}
    >
      {causes.map((c) => (
        <Element key={c.id} nom={c.nom} actif={c.actif} activer={activerCause.bind(null, c.id, !c.actif)} supprimer={supprimerCause.bind(null, c.id)}>
          <Formulaire titre={`Modifier ${c.nom}`} action={enregistrerCause.bind(null, c.id)}><ChampNom aide="Cause d’un arrêt" valeur={c.nom} /></Formulaire>
        </Element>
      ))}
    </Rubrique>
  );
}
