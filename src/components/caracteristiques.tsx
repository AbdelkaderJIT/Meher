"use client";
import { useRef, useState } from "react";
import { Formulaire } from "@/components/formulaire";
import { bouton, carte, champ } from "@/components/styles";
import type { Resultat } from "@/lib/resultat";

interface Props {
  enregistrer: (donnees: FormData) => Promise<Resultat>;
  initiales: { nom: string; valeur: string }[];
}

export function Caracteristiques({ enregistrer, initiales }: Props) {
  const compteur = useRef(initiales.length);
  const [lignes, setLignes] = useState(() => initiales.map((l, cle) => ({ ...l, cle })));
  return (
    <div className={carte}>
      <Formulaire titre="Caractéristiques" action={enregistrer} className="space-y-2">
        {lignes.length === 0 && <p className="text-slate-600">Aucune caractéristique. Exemple : « Pression de service », « 7 kg/cm² ».</p>}
        {lignes.map((l, i) => (
          <div key={l.cle} className="flex flex-wrap gap-2">
            <input name="nom" placeholder="Nom, ex. Pression de service" aria-label={`Caractéristique ${i + 1}`} defaultValue={l.nom} maxLength={200} className={`${champ} sm:w-64`} />
            <input name="valeur" placeholder="Valeur, ex. 7 kg/cm²" aria-label={`Valeur ${i + 1}`} defaultValue={l.valeur} maxLength={500} className={`${champ} min-w-48 flex-1 sm:w-auto`} />
            <button
              type="button"
              className={`${bouton} mt-1`}
              aria-label={`Retirer la ligne ${i + 1}`}
              onClick={() => window.confirm("Retirer cette ligne ? Elle sera supprimée à l’enregistrement.") && setLignes(lignes.filter((x) => x.cle !== l.cle))}
            >
              Retirer
            </button>
          </div>
        ))}
        <button type="button" className={bouton} onClick={() => setLignes([...lignes, { nom: "", valeur: "", cle: compteur.current++ }])}>Ajouter une ligne</button>
      </Formulaire>
    </div>
  );
}
