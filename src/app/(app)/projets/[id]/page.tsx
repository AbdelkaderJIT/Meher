import type { Metadata } from "next";
import { Caracteristiques } from "@/components/caracteristiques";
import { Formulaire } from "@/components/formulaire";
import { carte } from "@/components/styles";
import { formatJour } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatNombre } from "@/lib/formats";
import { sansTravailEnregistre } from "@/lib/gestion/projets";
import { texteRetard } from "@/lib/libelles";
import { bilanProjet } from "@/lib/planning/suivi";
import { exigerUtilisateur } from "@/lib/session";
import { enregistrerCaracteristiques, enregistrerFiche } from "../actions";
import { ChampsFiche } from "../champs-fiche";
import { Changements } from "./changements";
import { chargerProjet } from "./charger";

export const metadata: Metadata = { title: "Fiche projet" };

export default async function PageFiche({ params }: { params: Promise<{ id: string }> }) {
  await exigerUtilisateur();
  const { id } = await params;
  const { projet, resultat, retard, retardDepart } = await chargerProjet(id);
  const bilan = bilanProjet(projet.operations);
  const supprimable = await sansTravailEnregistre(db(), projet.id);
  const heures = (n: number) => `${formatNombre(n)} h`;
  const jour = (j: string | null) => (j ? formatJour(j) : "—");
  const fin = resultat?.aConfirmer ? "à confirmer" : jour(resultat?.fin ?? null);
  // A date still to confirm cannot also be provisional.
  const mention = resultat?.estimation ? " (estimation)" : resultat?.provisoire && !resultat.aConfirmer ? " (provisoire)" : "";

  const resultats: [string, string][] = [
    ["Fin prévue au départ", projet.finPrevueDepart ? formatJour(projet.finPrevueDepart) : projet.statut === "PLANIFIE" ? "Fixée au lancement" : "à confirmer"],
    [projet.statut === "LIVRE" ? "Fin réelle" : "Fin prévue aujourd’hui", fin + mention],
    ["Retard sur le plan de départ", retardDepart === null ? "—" : `${retardDepart} jour${Math.abs(retardDepart) > 1 ? "s" : ""} ouvré${Math.abs(retardDepart) > 1 ? "s" : ""}`],
    ["Retard", retard === null ? "—" : retard > 0 ? `⚠ ${texteRetard(retard)}` : "Aucun"],
    ["Marge avant livraison", retard === null ? "—" : retard > 0 ? "Aucune" : `${-retard} jour${-retard > 1 ? "s" : ""} ouvré${-retard > 1 ? "s" : ""}`],
    ["Avancement", `${Math.round(bilan.avancement * 100)} %`],
    ["Heures prévues", heures(bilan.heuresPrevues)],
    ["Heures réelles", heures(bilan.heuresReelles)],
    ["Dépassement", heures(bilan.depassement)],
    ["Temps perdu", heures(bilan.tempsPerdu)],
  ];
  const causes = Object.entries(bilan.tempsPerduParCause);

  return (
    <div className="space-y-6">
      <Changements id={projet.id} numero={projet.numero} statut={projet.statut} priorite={projet.priorite} archive={projet.archive} supprimable={supprimable} />
      <section>
        <h2 className="mb-2 text-lg font-semibold">Résultats</h2>
        <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {resultats.map(([nom, valeur]) => (
            <div key={nom} className={carte}>
              <dt className="text-sm text-slate-600">{nom}</dt>
              <dd className="text-lg font-semibold tabular-nums">{valeur}</dd>
            </div>
          ))}
        </dl>
        <div className={`${carte} mt-2`}>
          <h3 className="font-semibold">Temps perdu par cause</h3>
          {causes.length ? (
            <ul className="mt-1 text-sm">{causes.map(([cause, h]) => <li key={cause}>{cause} : {heures(h)}</li>)}</ul>
          ) : (
            <p className="mt-1 text-sm text-slate-600">Aucun temps perdu enregistré.</p>
          )}
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-lg font-semibold">Informations</h2>
        <div className={carte}>
          <Formulaire titre="Informations du projet" action={enregistrerFiche.bind(null, projet.id)}>
            <ChampsFiche valeurs={projet} />
          </Formulaire>
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-lg font-semibold">Caractéristiques techniques</h2>
        <Caracteristiques enregistrer={enregistrerCaracteristiques.bind(null, projet.id)} initiales={projet.caracteristiques} />
      </section>
    </div>
  );
}
