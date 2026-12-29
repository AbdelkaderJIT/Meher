import { champ, etiquette } from "@/components/styles";

interface Valeurs {
  numero: string;
  client: string;
  numeroCommande: string;
  dateDebut: string;
  livraisonPromise: string | null;
  remarques: string;
}

/** The information fields shared by creation and by the Fiche tab. */
export function ChampsFiche({ valeurs }: { valeurs: Partial<Valeurs> }) {
  return (
    <>
      <label className={`${etiquette} w-40`}>Numéro<input name="numero" placeholder="N° du projet" required maxLength={30} defaultValue={valeurs.numero} className={champ} /></label>
      <label className={`${etiquette} w-56`}>Client<input name="client" placeholder="Nom du client" maxLength={200} defaultValue={valeurs.client} className={champ} /></label>
      <label className={`${etiquette} w-44`}>N° de commande<input name="numeroCommande" placeholder="Réf. de la commande" maxLength={50} defaultValue={valeurs.numeroCommande} className={champ} /></label>
      <label className={`${etiquette} w-44`}>Date de début<input type="date" name="dateDebut" required defaultValue={valeurs.dateDebut} className={champ} /></label>
      <label className={`${etiquette} w-44`}>Livraison promise<input type="date" name="livraisonPromise" defaultValue={valeurs.livraisonPromise ?? ""} className={champ} /></label>
      <label className={`${etiquette} min-w-64 flex-1`}>Remarques<input name="remarques" placeholder="Note libre, facultative" maxLength={2000} defaultValue={valeurs.remarques} className={champ} /></label>
    </>
  );
}
