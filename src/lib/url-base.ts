// Neon gives two addresses for one database: "-pooler" (shared connections, for the
// app) and the same name without it (for changing the tables). Both are worked out
// from DATABASE_URL, so table changes always reach the database the app uses.
const NEON = /@[^/?]*\.neon\.tech(?=[:/?]|$)/;

/** For "prisma migrate": without the pooler. */
export function urlDirecte(url: string): string {
  return NEON.test(url) ? url.replace(/-pooler(?=\.[^/?@]*\.neon\.tech)/, "") : url;
}

/** For the application: "require" already checks the certificate today, a later "pg" version will not. */
export function urlVerifiee(url: string): string {
  return NEON.test(url) ? url.replace("sslmode=require", "sslmode=verify-full") : url;
}
