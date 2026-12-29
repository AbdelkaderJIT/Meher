"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const RUBRIQUES = [
  ["/parametres", "Général"],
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
            className={`rounded-md border px-3 py-2 text-sm ${actif ? "border-marine-900 bg-marine-900 font-semibold text-white underline underline-offset-4" : "border-slate-400 bg-white hover:bg-slate-200"}`}
          >
            {nom}
          </Link>
        );
      })}
    </nav>
  );
}
