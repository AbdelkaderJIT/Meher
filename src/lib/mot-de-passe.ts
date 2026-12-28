import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

export const LONGUEUR_MIN = 12;
const LONGUEUR_CLE = 32;
const N = 2 ** 15, R = 8, P = 3; // OWASP recommended scrypt setting, about 32 MB

function deriver(motDePasse: string, sel: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((ok, ko) =>
    scrypt(motDePasse.normalize("NFKC"), sel, LONGUEUR_CLE, { ...options, maxmem: 128 * 1024 * 1024 }, (e, cle) =>
      e ? ko(e) : ok(cle),
    ),
  );
}

export async function hacher(motDePasse: string): Promise<string> {
  const sel = randomBytes(16);
  const cle = await deriver(motDePasse, sel, { N, r: R, p: P });
  return ["scrypt", N, R, P, sel.toString("base64"), cle.toString("base64")].join("$");
}

export async function verifier(motDePasse: string, hash: string): Promise<boolean> {
  const [type, n, r, p, sel, cle] = hash.split("$");
  if (type !== "scrypt" || !sel || !cle) return false;
  const attendu = Buffer.from(cle, "base64");
  const obtenu = await deriver(motDePasse, Buffer.from(sel, "base64"), { N: Number(n), r: Number(r), p: Number(p) });
  return attendu.length === obtenu.length && timingSafeEqual(attendu, obtenu);
}
