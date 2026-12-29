"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LIENS = [
  { href: "/", nom: "Accueil" },
  { href: "/projets", nom: "Projets" },
  { href: "/charge", nom: "Charge" },
  { href: "/suivi", nom: "Suivi du jour" },
  { href: "/parametres", nom: "Paramètres" },
];

export function Navigation() {
  const chemin = usePathname();
  return (
    <nav aria-label="Menu principal" className="flex flex-wrap gap-1">
      {LIENS.map(({ href, nom }) => {
        const actif = href === "/" ? chemin === "/" : chemin === href || chemin.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={actif ? "page" : undefined}
            className={`whitespace-nowrap border-b-[5px] px-2 pt-5 pb-3.5 text-sm lg:px-3 lg:text-lg xl:px-5 ${
              actif ? "border-orange font-bold text-white hover:text-white" : "border-transparent font-semibold text-slate-300 hover:text-white"
            }`}
          >
            {nom}
          </Link>
        );
      })}
    </nav>
  );
}
