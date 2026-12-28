import type { Metadata } from "next";
import { EnTete, EtatVide } from "@/components/page";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Paramètres" };

export default async function PageParametres() {
  await exigerUtilisateur();
  return (
    <>
      <EnTete titre="Paramètres" />
      <EtatVide titre="Réglages à venir">La gestion des ouvriers, des machines, des métiers et des modèles n’est pas encore disponible dans cette version.</EtatVide>
    </>
  );
}
