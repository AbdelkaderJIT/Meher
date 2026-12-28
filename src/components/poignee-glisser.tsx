"use client";
import { useState, useTransition } from "react";
import type { Resultat } from "@/lib/resultat";

interface Props {
  id: number;
  numero: number;
  /** Moves the operation onto another one. */
  placer: (id: number, cible: number) => Promise<Resultat>;
}

// Pointer events, not HTML drag and drop: the latter does not work by touch on a
// tablet. The row under the finger carries data-operation. ↑ and ↓ do the same.
export function PoigneeGlisser({ id, numero, placer }: Props) {
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useState<Resultat>({});
  return (
    <>
      <button
        type="button"
        aria-label={`Glisser l’opération ${numero}`}
        title="Glisser pour déplacer"
        disabled={enCours}
        className="mr-1 cursor-grab touch-none rounded px-1 text-slate-500 hover:bg-slate-200 active:cursor-grabbing"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          const ligne = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-operation]");
          const cible = Number(ligne?.dataset.operation);
          if (cible && cible !== id) demarrer(async () => setEtat(await placer(id, cible)));
        }}
      >
        ⠿
      </button>
      {etat.erreur && <span role="alert" className="text-red-800">{etat.erreur}</span>}
    </>
  );
}
