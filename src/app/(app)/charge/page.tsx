import type { Metadata } from "next";
import { EnTete, EtatVide } from "@/components/page";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Charge" };

export default async function PageCharge() {
  await exigerUtilisateur();
  return (
    <>
      <EnTete titre="Charge" />
      <EtatVide titre="Aucune charge à afficher">La charge des ouvriers et des machines apparaîtra ici dès qu’un projet sera lancé.</EtatVide>
    </>
  );
}
