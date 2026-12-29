import type { Metadata } from "next";
import Link from "next/link";
import { ChampNom } from "@/components/champ-nom";
import { BoutonAction, Formulaire } from "@/components/formulaire";
import { Element } from "@/components/element";
import { Rubrique } from "@/components/rubrique";
import { db } from "@/lib/db";
import { resumeOperations } from "@/lib/formats";
import { exigerUtilisateur } from "@/lib/session";
import { activerModele, creerModele, dupliquerModele, supprimerModele } from "./actions";

export const metadata: Metadata = { title: "Modèles" };

export default async function PageModeles() {
  await exigerUtilisateur();
  const modeles = await db().modele.findMany({ orderBy: [{ actif: "desc" }, { nom: "asc" }], include: { operations: { select: { heuresPrevues: true } } } });
  return (
    <Rubrique
      titre="Modèles"
      aide="Des chaudières types, réutilisées pour créer des projets. Modifier un modèle ne change pas les projets existants."
      vide="Aucun modèle"
      nombre={modeles.length}
      ajout={<Formulaire titre="Nouveau modèle" envoyer="Créer" action={creerModele}><ChampNom aide="Chaudière type" /></Formulaire>}
    >
      {modeles.map((m) => (
        <Element
          key={m.id}
          nom={m.nom}
          details={
            <>
              <p>{resumeOperations(m.operations)}</p>
              <p className="mt-2 flex flex-wrap items-center gap-3">
                <Link href={`/parametres/modeles/${m.id}`} aria-label={m.nom} className="font-semibold text-marine-900 underline underline-offset-4">Ouvrir</Link>
                <BoutonAction action={dupliquerModele.bind(null, m.id)}>Dupliquer</BoutonAction>
              </p>
            </>
          }
          actif={m.actif}
          activer={activerModele.bind(null, m.id, !m.actif)}
          supprimer={supprimerModele.bind(null, m.id)}
          confirmation={`Supprimer le modèle « ${m.nom} » et toutes ses opérations ?`}
        />
      ))}
    </Rubrique>
  );
}
