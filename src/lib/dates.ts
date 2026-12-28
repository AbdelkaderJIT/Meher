// Calendar days travel through the app as "YYYY-MM-DD" text, never as a moment
// in time, so that no time zone can shift them.

export type Jour = string;

const FORMAT_TUNIS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Tunis",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The current calendar day in Tunis. */
export function aujourdhui(maintenant: Date = new Date()): Jour {
  return FORMAT_TUNIS.format(maintenant);
}

export function estJour(texte: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texte)) return false;
  const date = new Date(`${texte}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === texte;
}

/** For Prisma @db.Date columns, which use midnight UTC. */
export function versBase(jour: Jour): Date {
  if (!estJour(jour)) throw new Error(`Invalid day: ${jour}`);
  return new Date(`${jour}T00:00:00Z`);
}

export function depuisBase(date: Date): Jour {
  return date.toISOString().slice(0, 10);
}

/** dd/mm/yyyy */
export function formatJour(jour: Jour): string {
  const [annee, mois, j] = jour.split("-");
  return `${j}/${mois}/${annee}`;
}

/** "lundi 4 janvier 2027" */
export function formatJourLong(jour: Jour): string {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" }).format(versBase(jour));
}
