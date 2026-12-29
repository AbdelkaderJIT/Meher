"use client";
import { useState, useTransition } from "react";
import type { Resultat } from "@/lib/resultat";
import { appeler } from "./appeler";

const BORD = 90; // px
const PAS = 18;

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
        // The list is longer than the screen: it scrolls when the finger nears the top or the bottom.
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          if (e.clientY < BORD) window.scrollBy(0, -PAS);
          else if (e.clientY > window.innerHeight - BORD) window.scrollBy(0, PAS);
        }}
        onPointerUp={(e) => {
          const ligne = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-operation]");
          const cible = Number(ligne?.dataset.operation);
          if (cible && cible !== id) demarrer(async () => setEtat(await appeler(() => placer(id, cible))));
        }}
      >
        ⠿
      </button>
      {etat.erreur && <span role="alert" className="font-bold text-rouge">{etat.erreur}</span>}
    </>
  );
}
