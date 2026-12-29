import { tableauCharge } from "@/lib/charge";
import { db } from "@/lib/db";
import { lireAtelier } from "@/lib/gestion/charge";

async function principal() {
  const { activite } = await lireAtelier(db(), "2027-01-13");
  const t = tableauCharge(activite, { depuis: "2027-01-04" });
  console.log(JSON.stringify(t.machines.map((l) => [l.nom, l.semaines.map((s) => s.heures)])));
  await db().$disconnect();
}
void principal();
