import { describe, expect, it } from "vitest";
import { texteTerminees } from "@/lib/libelles";

describe("how far a part is", () => {
  it("counts the finished operations out of all", () => {
    expect(texteTerminees(0, 11)).toBe("0 sur 11");
    expect(texteTerminees(1, 4)).toBe("1 sur 4 terminée");
    expect(texteTerminees(5, 9)).toBe("5 sur 9 terminées");
  });
});
