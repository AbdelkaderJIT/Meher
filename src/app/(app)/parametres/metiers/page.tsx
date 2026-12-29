import type { Metadata } from "next";
import { ChampNom } from "@/components/champ-nom";
import { Element } from "@/components/element";
import { Formulaire } from "@/components/formulaire";
import { Rubrique } from "@/components/rubrique";
import { db } from "@/lib/db";
import { exigerUtilisateur } from "@/lib/session";
import { activerMetier, enregistrerMetier, supprimerMetier } from "../actions";

export const metadata: Metadata = { title: "Métiers" };

const necessite = (coche: boolean) => (
  <label className="flex items-center gap-2 py-2 text-sm font-semibold">
    <input type="checkbox" name="necessiteOuvrier" defaultChecked={coche} className="size-5" />
    Nécessite un ouvrier
  </label>
);

export default async function PageMetiers() {
  await exigerUtilisateur();
  const metiers = await db().metier.findMany({ orderBy: [{ actif: "desc" }, { ordre: "asc" }] });
  return (
    <Rubrique
      titre="Métiers"
      aide="Décochez « Nécessite un ouvrier » pour un travail fait par une machine seule : aucune alerte « Non affectée »."
      vide="Aucun métier"
      nombre={metiers.length}
      ajout={<Formulaire titre="Ajouter un métier" envoyer="Ajouter" vider action={enregistrerMetier.bind(null, null)}><ChampNom aide="Ex. Soudeur" />{necessite(true)}</Formulaire>}
    >
      {metiers.map((m) => (
        <Element
          key={m.id}
          nom={m.nom}
          details={m.necessiteOuvrier ? "Nécessite un ouvrier" : "Sans ouvrier"}
          actif={m.actif}
          activer={activerMetier.bind(null, m.id, !m.actif)}
          supprimer={supprimerMetier.bind(null, m.id)}
        >
          <Formulaire titre={`Modifier ${m.nom}`} action={enregistrerMetier.bind(null, m.id)}><ChampNom aide="Ex. Soudeur" valeur={m.nom} />{necessite(m.necessiteOuvrier)}</Formulaire>
        </Element>
      ))}
    </Rubrique>
  );
}
