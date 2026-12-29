import { describe, expect, it } from "vitest";
import { texteBloquees, texteTerminees } from "@/lib/libelles";

describe("how far a part is", () => {
  it("counts the finished operations out of all", () => {
    expect(texteTerminees(0, 11)).toBe("0 sur 11");
    expect(texteTerminees(1, 4)).toBe("1 sur 4 terminée");
    expect(texteTerminees(5, 9)).toBe("5 sur 9 terminées");
  });
});

describe("blocked work in a closed part", () => {
  it("says how many operations are blocked, and nothing when none is", () => {
    expect(texteBloquees(0)).toBe("");
    expect(texteBloquees(1)).toBe("1 opération bloquée");
    expect(texteBloquees(3)).toBe("3 opérations bloquées");
  });
});
