import { aujourdhui, estJourSaisi } from "@/lib/dates";
import { db } from "@/lib/db";
import { exportCharge } from "@/lib/gestion/export";
import { lirePeriode } from "@/lib/periode";
import { refuserSiAnonyme } from "@/lib/session";
import { telecharger } from "@/lib/telecharger";

/** Always all projects: the week and the period are those of the screen. */
export async function GET(requete: Request) {
  const refus = await refuserSiAnonyme();
  if (refus) return refus;
  const recherche = new URL(requete.url).searchParams;
  const jour = aujourdhui();
  const lireJour = (nom: string) => {
    const texte = recherche.get(nom);
    return texte && estJourSaisi(texte) ? texte : jour;
  };
  return telecharger(await exportCharge(db(), { depuis: lireJour("depuis"), periode: lirePeriode(recherche.get("periode")), date: lireJour("date") }, jour));
}
