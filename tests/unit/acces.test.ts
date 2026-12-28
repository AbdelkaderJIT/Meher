// Every page, server action and API route must check the login itself.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const fichiers = readdirSync("src/app", { recursive: true, encoding: "utf8" })
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => !f.startsWith("connexion/"));
const lire = (f: string) => readFileSync(`src/app/${f}`, "utf8");
const compter = (texte: string, motif: RegExp) => texte.match(motif)?.length ?? 0;

describe("access control", () => {
  const pages = fichiers.filter((f) => /(^|\/)page\.tsx$/.test(f));
  it("finds the pages", () => expect(pages.length).toBeGreaterThanOrEqual(5));
  it.each(pages)("page %s", (f) => expect(lire(f)).toContain("await exigerUtilisateur()"));

  const autres = fichiers.filter((f) => /\.tsx?$/.test(f));
  it("API routes and server actions", () => {
    for (const f of autres) {
      const texte = lire(f);
      const exportees = compter(texte, /^export async function /gm);
      if (/(^|\/)route\.ts$/.test(f)) expect(compter(texte, /await refuserSiAnonyme\(\)/g), f).toBe(exportees);
      if (/^["']use server["']/.test(texte)) expect(compter(texte, /await exigerUtilisateur\(\)/g), f).toBe(exportees);
    }
  });
});
