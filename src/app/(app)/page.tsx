import type { Metadata } from "next";
import { EnTete, EtatVide } from "@/components/page";
import { aujourdhui, formatJourLong } from "@/lib/dates";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function PageTableauDeBord() {
  await exigerUtilisateur();
  return (
    <>
      <EnTete titre="Tableau de bord" sousTitre={`Aujourd’hui : ${formatJourLong(aujourdhui())}`} />
      <EtatVide titre="Aucun projet pour le moment">Les projets, leurs dates de fin et les alertes s’afficheront ici.</EtatVide>
    </>
  );
}
