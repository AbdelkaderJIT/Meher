import { aujourdhui } from "@/lib/dates";
import { db } from "@/lib/db";
import { exportProjet } from "@/lib/gestion/export";
import { refuserSiAnonyme } from "@/lib/session";
import { telecharger } from "@/lib/telecharger";

export async function GET(_requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const refus = await refuserSiAnonyme();
  if (refus) return refus;
  const { id } = await params;
  const rapport = /^\d{1,9}$/.test(id) ? await exportProjet(db(), Number(id), aujourdhui()) : null;
  return rapport ? telecharger(rapport) : Response.json({ erreur: "Projet introuvable." }, { status: 404 });
}
