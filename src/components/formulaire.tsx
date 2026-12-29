"use client";
import { useState, useTransition } from "react";
import type { Resultat } from "@/lib/resultat";
import { appeler } from "./appeler";
import { bouton, boutonPrincipal } from "./styles";

export function Message({ etat }: { etat: Resultat }) {
  if (etat.erreur) return <p role="alert" className="w-full rounded-md border border-rouge bg-rouge-leger px-3 py-2 text-sm font-bold text-rouge-fonce">{etat.erreur}</p>;
  if (etat.ok) return <p role="status" className="w-full text-sm font-bold text-vert-fonce">{etat.ok}</p>;
  return null;
}

interface Props {
  titre: string; // accessible name
  action: (donnees: FormData) => Promise<Resultat>;
  envoyer?: string;
  /** Empty the fields after success, for the "add" forms. */
  vider?: boolean;
  annuler?: () => void;
  apresSucces?: () => void;
  apresRefus?: () => void;
  className?: string;
  /** For long forms: classes of the button row, which then also shows the message. */
  barre?: string;
  children: React.ReactNode;
}

// Not <form action={…}>: React would empty the fields even after an error.
export function Formulaire({ titre, action, envoyer = "Enregistrer", vider, annuler, apresSucces, apresRefus, className = "flex flex-wrap items-end gap-3", barre, children }: Props) {
  const [etat, setEtat] = useState<Resultat>({});
  const [enCours, demarrer] = useTransition();
  return (
    <form
      aria-label={titre}
      method="post"
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const formulaire = e.currentTarget;
        const donnees = new FormData(formulaire);
        setEtat({});
        demarrer(async () => {
          const resultat: Resultat = await appeler(() => action(donnees));
          setEtat(resultat);
          if (!resultat.ok) return apresRefus?.();
          if (vider) formulaire.reset();
          apresSucces?.();
        });
      }}
    >
      {children}
      <div className={barre ?? "flex gap-2"}>
        <button disabled={enCours} className={boutonPrincipal}>{envoyer}</button>
        {annuler && <button type="button" onClick={annuler} className={bouton}>Annuler</button>}
        {barre && <Message etat={etat} />}
      </div>
      {!barre && <Message etat={etat} />}
    </form>
  );
}

interface PropsBouton {
  action: () => Promise<Resultat>;
  confirmation?: string;
  libelle?: string; // accessible name, when the visible text is not enough
  className?: string;
  disabled?: boolean;
  children: React.ReactNode;
}

export function BoutonAction({ action, confirmation, libelle, className = bouton, disabled, children }: PropsBouton) {
  const [etat, setEtat] = useState<Resultat>({});
  const [enCours, demarrer] = useTransition();
  return (
    <>
      <button
        type="button"
        aria-label={libelle}
        title={libelle}
        className={className}
        disabled={disabled || enCours}
        onClick={() => {
          if (confirmation && !window.confirm(confirmation)) return;
          setEtat({});
          demarrer(async () => setEtat(await appeler(action)));
        }}
      >
        {children}
      </button>
      {etat.erreur && <Message etat={etat} />}
    </>
  );
}
