import { aujourdhui } from "@/lib/dates";
import { db } from "@/lib/db";
import { sauvegarder } from "@/lib/gestion/sauvegarde";
import { refuserSiAnonyme } from "@/lib/session";
import { telechargerFichier } from "@/lib/telecharger";

export async function GET() {
  const refus = await refuserSiAnonyme();
  if (refus) return refus;
  return telechargerFichier(`Sauvegarde ${aujourdhui()}.json.gz`, "application/gzip", await sauvegarder(db()));
}
