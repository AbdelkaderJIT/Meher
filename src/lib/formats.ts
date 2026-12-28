/** 7.5 → "7,5", without thousands separator so that it can be typed back. */
export const formatNombre = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2, useGrouping: false });

/** "1 opération", "45 opérations", with their hours. */
export function resumeOperations(operations: { heuresPrevues: unknown }[]) {
  const heures = Math.round(operations.reduce((total, o) => total + Number(o.heuresPrevues), 0) * 100) / 100;
  return `${operations.length} opération${operations.length > 1 ? "s" : ""}, ${formatNombre(heures)} heure${heures > 1 ? "s" : ""} prévue${heures > 1 ? "s" : ""}`;
}
