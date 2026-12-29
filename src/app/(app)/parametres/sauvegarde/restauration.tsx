"use client";
import { useState, useTransition } from "react";
import { appeler } from "@/components/appeler";
import { Message } from "@/components/formulaire";
import { bouton, boutonPrincipal, champ, etiquette } from "@/components/styles";
import type { Resultat } from "@/lib/resultat";
import { restaurerSauvegarde, verifierSauvegarde } from "./actions";

const TAILLE_MAX = 7_900_000; // just under the upload limit of next.config.ts
const CONFIRMATION =
  "Remplacer toutes les données actuelles par celles de cette sauvegarde ? Tout ce qui a été saisi depuis la sauvegarde sera perdu.";

export function Restauration() {
  const [fichier, setFichier] = useState<File | null>(null);
  const [verifie, setVerifie] = useState(false);
  const [etat, setEtat] = useState<Resultat>({});
  const [enCours, demarrer] = useTransition();

  function envoyer(action: (donnees: FormData) => Promise<Resultat>, apres: (resultat: Resultat) => void) {
    if (!fichier) return setEtat({ erreur: "Choisissez un fichier de sauvegarde." });
    if (fichier.size > TAILLE_MAX) return setEtat({ erreur: "Ce fichier est trop gros pour être une sauvegarde de cette application." });
    const donnees = new FormData();
    donnees.set("fichier", fichier);
    setEtat({});
    demarrer(async () => {
      const resultat: Resultat = await appeler(() => action(donnees));
      setEtat(resultat);
      apres(resultat);
    });
  }

  return (
    <form
      aria-label="Restaurer une sauvegarde"
      method="post"
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        envoyer(verifierSauvegarde, (r) => setVerifie(Boolean(r.ok)));
      }}
    >
      <label className={etiquette}>
        Fichier de sauvegarde
        <input
          type="file"
          accept=".gz,.json"
          disabled={enCours}
          className={champ}
          onChange={(e) => {
            setFichier(e.target.files?.[0] ?? null);
            setVerifie(false);
            setEtat({});
          }}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button disabled={enCours} className={bouton}>Vérifier le fichier</button>
        {verifie && (
          <button
            type="button"
            disabled={enCours}
            className={boutonPrincipal}
            onClick={() => {
              if (window.confirm(CONFIRMATION)) envoyer(restaurerSauvegarde, () => setVerifie(false));
            }}
          >
            Remplacer toutes les données
          </button>
        )}
      </div>
      {/* The result can be drawn before the transition ends: never both. */}
      {enCours && !etat.ok && !etat.erreur && <p role="status" className="text-sm">Un instant…</p>}
      <Message etat={etat} />
    </form>
  );
}
