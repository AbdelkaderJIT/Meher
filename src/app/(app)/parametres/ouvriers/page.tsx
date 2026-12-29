import type { Metadata } from "next";
import { Element } from "@/components/element";
import { Formulaire } from "@/components/formulaire";
import { Rubrique } from "@/components/rubrique";
import { champ, etiquette } from "@/components/styles";
import { db } from "@/lib/db";
import { exigerUtilisateur } from "@/lib/session";
import { activerOuvrier, enregistrerOuvrier, supprimerOuvrier } from "../actions";

export const metadata: Metadata = { title: "Ouvriers" };

export default async function PageOuvriers() {
  await exigerUtilisateur();
  const [ouvriers, metiers] = await Promise.all([
    db().ouvrier.findMany({ orderBy: [{ actif: "desc" }, { metier: { ordre: "asc" } }, { nom: "asc" }], include: { metier: true, metiersSecondaires: { include: { metier: true } } } }),
    db().metier.findMany({ where: { necessiteOuvrier: true }, orderBy: { ordre: "asc" } }),
  ]);

  // Active métiers, plus the ones already chosen: editing must not change them silently.
  const fiche = (nom?: string, principal?: number, autres: number[] = []) => (
    <>
      <label className={etiquette}>
        Nom
        <input name="nom" placeholder="Nom de l’ouvrier" required maxLength={100} className={champ} defaultValue={nom} />
      </label>
      <label className={etiquette}>
        Métier principal
        <select name="metierId" required defaultValue={principal ?? ""} className={champ}>
          <option value="" disabled>Choisir son métier…</option>
          {metiers.filter((m) => m.actif || m.id === principal).map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
        </select>
      </label>
      <fieldset className="w-full">
        <legend className="text-sm font-semibold">Autres métiers (facultatif)</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {metiers.filter((m) => m.actif || autres.includes(m.id)).map((m) => (
            <label key={m.id} className="flex items-center gap-2 py-1 text-sm">
              <input type="checkbox" name="secondaires" value={m.id} defaultChecked={autres.includes(m.id)} className="size-5" />
              {m.nom}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );

  return (
    <Rubrique
      titre="Ouvriers"
      aide="Un ouvrier déjà utilisé ne peut pas être supprimé : désactivez-le."
      vide="Aucun ouvrier"
      nombre={ouvriers.length}
      ajout={<Formulaire titre="Ajouter un ouvrier" envoyer="Ajouter" vider action={enregistrerOuvrier.bind(null, null)}>{fiche()}</Formulaire>}
    >
      {ouvriers.map((o) => {
        const autres = o.metiersSecondaires.map((m) => m.metier);
        return (
          <Element
            key={o.id}
            nom={o.nom}
            details={`${o.metier.nom}${autres.length ? ` · aussi : ${autres.map((m) => m.nom).join(", ")}` : ""}`}
            actif={o.actif}
            activer={activerOuvrier.bind(null, o.id, !o.actif)}
            supprimer={supprimerOuvrier.bind(null, o.id)}
          >
            <Formulaire titre={`Modifier ${o.nom}`} action={enregistrerOuvrier.bind(null, o.id)}>
              {fiche(o.nom, o.metierId, autres.map((m) => m.id))}
            </Formulaire>
          </Element>
        );
      })}
    </Rubrique>
  );
}
