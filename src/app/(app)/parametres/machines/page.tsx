import type { Metadata } from "next";
import { ChampNom } from "@/components/champ-nom";
import { Element } from "@/components/element";
import { Formulaire } from "@/components/formulaire";
import { Rubrique } from "@/components/rubrique";
import { db } from "@/lib/db";
import { exigerUtilisateur } from "@/lib/session";
import { activerMachine, enregistrerMachine, supprimerMachine } from "../actions";

export const metadata: Metadata = { title: "Machines" };

export default async function PageMachines() {
  await exigerUtilisateur();
  const machines = await db().machine.findMany({ orderBy: [{ actif: "desc" }, { nom: "asc" }] });
  return (
    <Rubrique
      titre="Machines"
      aide="Une machine fait une seule opération à la fois."
      vide="Aucune machine"
      nombre={machines.length}
      ajout={<Formulaire titre="Ajouter une machine" envoyer="Ajouter" vider action={enregistrerMachine.bind(null, null)}><ChampNom aide="Ex. Rouleuse" /></Formulaire>}
    >
      {machines.map((m) => (
        <Element key={m.id} nom={m.nom} actif={m.actif} activer={activerMachine.bind(null, m.id, !m.actif)} supprimer={supprimerMachine.bind(null, m.id)}>
          <Formulaire titre={`Modifier ${m.nom}`} action={enregistrerMachine.bind(null, m.id)}><ChampNom aide="Ex. Rouleuse" valeur={m.nom} /></Formulaire>
        </Element>
      ))}
    </Rubrique>
  );
}
