"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { onglet } from "./styles";

const RUBRIQUES = [
  ["/parametres", "Vue d’ensemble"],
  ["/parametres/general", "Général"],
  ["/parametres/ouvriers", "Ouvriers"],
  ["/parametres/absences", "Congés et absences"],
  ["/parametres/machines", "Machines"],
  ["/parametres/jours-fermes", "Jours fermés"],
  ["/parametres/metiers", "Métiers"],
  ["/parametres/causes", "Causes de temps perdu"],
  ["/parametres/modeles", "Modèles"],
  ["/parametres/sauvegarde", "Sauvegarde"],
] as const;

export function SousNavigation({ titre = "Rubriques des paramètres", rubriques = RUBRIQUES }: { titre?: string; rubriques?: readonly (readonly [string, string])[] }) {
  const chemin = usePathname();
  return (
    <nav aria-label={titre} className="mb-6 flex flex-wrap gap-2">
      {rubriques.map(([href, nom]) => {
        // The first section is also the start of the address of all the others.
        const actif = href === rubriques[0]![0] ? chemin === href : chemin.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={actif ? "page" : undefined}
            className={onglet(actif)}
          >
            {nom}
          </Link>
        );
      })}
    </nav>
  );
}
