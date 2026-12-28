import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { aujourdhui } from "@/lib/dates";
import { db } from "@/lib/db";
import { vueProjet } from "@/lib/gestion/vue";

/** Once per visit, shared by the header and the tab. */
export const chargerProjet = cache(async (id: string) => {
  const vue = /^\d{1,9}$/.test(id) ? await vueProjet(db(), Number(id), aujourdhui()) : null;
  if (!vue) notFound();
  return vue;
});
