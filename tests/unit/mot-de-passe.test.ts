import { expect, it } from "vitest";
import { hacher, verifier } from "@/lib/mot-de-passe";

it("hashes with a new salt each time and verifies", async () => {
  const [a, b] = await Promise.all([hacher("chaudière-à-vapeur"), hacher("chaudière-à-vapeur")]);
  expect(a).not.toBe(b);
  expect(a).not.toContain("vapeur");
  expect(await verifier("chaudière-à-vapeur", a)).toBe(true);
  expect(await verifier("Chaudière-à-vapeur", a)).toBe(false);
  expect(await verifier("x", "texte invalide")).toBe(false);
});
