import type { Metadata } from "next";
import { EnTete, EtatVide } from "@/components/page";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Suivi du jour" };

export default async function PageSuivi() {
  await exigerUtilisateur();
  return (
    <>
      <EnTete titre="Suivi du jour" />
      <EtatVide titre="Rien à suivre pour le moment">Le travail de chaque ouvrier s’affichera ici dès qu’un projet sera lancé.</EtatVide>
    </>
  );
}
