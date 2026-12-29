import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_ECHECS_PAR_IP, MAX_ECHECS_TOTAL, tenterConnexion } from "@/lib/connexion";
import { hacher } from "@/lib/mot-de-passe";
import { baseDeTest } from "../base";

const base = baseDeTest();
const EMAIL = "connexion@exemple.local";
const BON = "le-bon-mot-de-passe";

const compte = async (motDePasse: string) => {
  const motDePasseHash = await hacher(motDePasse);
  await base.utilisateur.upsert({ where: { email: EMAIL }, create: { email: EMAIL, motDePasseHash }, update: { motDePasseHash } });
};
beforeEach(async () => {
  await base.echecConnexion.deleteMany();
  await compte(BON);
});
afterAll(async () => {
  await base.echecConnexion.deleteMany();
  await base.utilisateur.deleteMany({ where: { email: EMAIL } });
  await base.$disconnect();
});

const essayer = (motDePasse: string, ip: string, appareil?: string) => tenterConnexion(EMAIL, motDePasse, ip, appareil);
/** A first successful login: what the browser then keeps. */
const appareilConnu = async () => {
  const r = await essayer(BON, "10.0.0.1");
  if (!r.ok) throw new Error(r.raison);
  return r.appareil;
};
/** A stranger who changes address at will fills the limit of the whole site. */
const attaquer = async () => {
  for (let i = 0; i < MAX_ECHECS_TOTAL; i++) await essayer("mauvais", `203.0.113.${Math.floor(i / MAX_ECHECS_PAR_IP)}`);
};

describe("a browser that has already logged in", () => {
  it("is not locked out by the failures of strangers", async () => {
    const appareil = await appareilConnu();
    await attaquer();
    expect(await essayer(BON, "10.0.0.1")).toEqual({ ok: false, raison: "bloque" }); // a new browser is
    expect((await essayer(BON, "10.0.0.1", appareil)).ok).toBe(true);
    // Even from the address the stranger has used.
    expect((await essayer(BON, "203.0.113.0", appareil)).ok).toBe(true);
    const r = await essayer(BON, "10.0.0.1", appareil);
    expect(r.ok && r.appareil).toBe(appareil); // the same mark is kept
  });

  it("still has its own limit", async () => {
    const appareil = await appareilConnu();
    for (let i = 0; i < MAX_ECHECS_PAR_IP; i++) await essayer("mauvais", `10.0.1.${i}`, appareil);
    expect(await essayer(BON, "10.0.2.1", appareil)).toEqual({ ok: false, raison: "bloque" });
    expect((await essayer(BON, "10.0.2.2")).ok).toBe(true);
  });

  it("is only recognised with a genuine mark, signed with the current password", async () => {
    const appareil = await appareilConnu();
    await compte("un-autre-mot-de-passe");
    await attaquer();
    for (const marque of [appareil, "abc.def", "n’importe quoi", ""]) {
      expect(await essayer("un-autre-mot-de-passe", "10.0.0.9", marque)).toEqual({ ok: false, raison: "bloque" });
    }
  });
});
