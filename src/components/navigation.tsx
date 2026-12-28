"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LIENS = [
  { href: "/", nom: "Tableau de bord" },
  { href: "/projets", nom: "Projets" },
  { href: "/suivi", nom: "Suivi du jour" },
  { href: "/charge", nom: "Charge" },
  { href: "/parametres", nom: "Paramètres" },
];

export function Navigation() {
  const chemin = usePathname();
  return (
    <nav aria-label="Menu principal" className="flex gap-1 overflow-x-auto lg:flex-col">
      {LIENS.map(({ href, nom }) => {
        const actif = href === "/" ? chemin === "/" : chemin === href || chemin.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={actif ? "page" : undefined}
            className={`whitespace-nowrap rounded-md border-b-4 px-3 py-2.5 lg:border-b-0 lg:border-l-4 ${
              actif ? "border-braise-600 bg-marine-800 font-semibold text-white" : "border-transparent text-slate-200 hover:bg-marine-800"
            }`}
          >
            {nom}
          </Link>
        );
      })}
    </nav>
  );
}
