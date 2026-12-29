import type { Metadata } from "next";
import { Formulaire } from "@/components/formulaire";
import { carte, champ, etiquette } from "@/components/styles";
import { db } from "@/lib/db";
import { formatNombre } from "@/lib/formats";
import { exigerUtilisateur } from "@/lib/session";
import { enregistrerParametres } from "./actions";

export const metadata: Metadata = { title: "Paramètres" };

const JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

export default async function PageGeneral() {
  await exigerUtilisateur();
  const p = await db().parametres.findUniqueOrThrow({ where: { id: 1 } });
  return (
    <>
      <h2 className="mb-4 text-xl font-semibold">Général</h2>
      <div className={`${carte} max-w-xl`}>
        <Formulaire titre="Réglages généraux" action={enregistrerParametres} className="space-y-4">
          <label className={etiquette}>
            Nom de l’entreprise
            <input name="nomEntreprise" placeholder="Nom de votre société" defaultValue={p.nomEntreprise} maxLength={100} className={champ} />
          </label>
          <label className={etiquette}>
            Heures de travail par jour
            <input name="heuresParJour" placeholder="Durée d’une journée, ex. 8" inputMode="decimal" required defaultValue={formatNombre(Number(p.heuresParJour))} className={champ} />
          </label>
          <fieldset>
            <legend className="text-sm font-medium">Jours ouvrés</legend>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-2">
              {JOURS.map((nom, i) => (
                <label key={nom} className="flex items-center gap-2 py-1">
                  <input type="checkbox" name="joursOuvres" value={i + 1} defaultChecked={p.joursOuvres.includes(i + 1)} className="size-5" />
                  {nom}
                </label>
              ))}
            </div>
          </fieldset>
          <label className={etiquette}>
            Absences imprévues (%)
            <input name="tauxAbsence" placeholder="De 0 à 99, ex. 5" inputMode="decimal" required defaultValue={formatNombre(Math.round(Number(p.tauxAbsence) * 10_000) / 100)} className={champ} />
            <span className="mt-1 block font-normal text-slate-600">
              Allonge le travail restant fait par des ouvriers. 0 = sans effet.
            </span>
          </label>
        </Formulaire>
      </div>
    </>
  );
}
