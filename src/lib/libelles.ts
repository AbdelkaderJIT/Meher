export const PRIORITES = { URGENTE: "Urgente", HAUTE: "Haute", NORMALE: "Normale" } as const;
export const STATUTS_PROJET = { PLANIFIE: "Planifié", EN_COURS: "En cours", EN_PAUSE: "En pause", LIVRE: "Livré" } as const;
export const STATUTS_OPERATION = { A_FAIRE: "À faire", EN_COURS: "En cours", TERMINEE: "Terminée", BLOQUEE: "Bloquée" } as const;

/** "2 jours de retard", "1 jour d’avance", "À la date promise". */
export function texteRetard(jours: number | null): string {
  if (jours === null) return "—";
  if (jours === 0) return "À la date promise";
  const n = Math.abs(jours);
  return `${n} jour${n > 1 ? "s" : ""} ${jours > 0 ? "de retard" : "d’avance"}`;
}

/** "0 sur 11", "1 sur 4 terminée", "5 sur 9 terminées". */
export function texteTerminees(terminees: number, total: number): string {
  return `${terminees} sur ${total}${terminees ? ` terminée${terminees > 1 ? "s" : ""}` : ""}`;
}

export function texteBloquees(n: number): string {
  return n ? `${n} opération${n > 1 ? "s" : ""} bloquée${n > 1 ? "s" : ""}` : "";
}

export function texteNonAffectees(n: number): string {
  return n ? `${n} non affectée${n > 1 ? "s" : ""}` : "";
}
