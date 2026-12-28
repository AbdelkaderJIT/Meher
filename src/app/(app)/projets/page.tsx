import type { Metadata } from "next";
import { EnTete, EtatVide } from "@/components/page";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Projets" };

export default async function PageProjets() {
  await exigerUtilisateur();
  return (
    <>
      <EnTete titre="Projets" />
      <EtatVide titre="Aucun projet pour le moment">La création de projets n’est pas encore disponible dans cette version.</EtatVide>
    </>
  );
}
