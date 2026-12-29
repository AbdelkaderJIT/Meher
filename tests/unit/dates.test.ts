import { afterEach, describe, expect, it, vi } from "vitest";
import { aujourdhui, depuisBase, estJour, estJourSaisi, formatJour, formatJourLong, versBase } from "@/lib/dates";

describe("dates", () => {
  it("uses the Tunis day, not the UTC day", () => {
    expect(aujourdhui(new Date("2027-01-04T22:59:00Z"))).toBe("2027-01-04");
    expect(aujourdhui(new Date("2027-01-04T23:00:00Z"))).toBe("2027-01-05");
  });
  afterEach(() => void vi.unstubAllEnvs());
  it("can be simulated to try the example, but never for a given moment", () => {
    vi.stubEnv("DATE_SIMULEE", "2027-01-13");
    expect(aujourdhui()).toBe("2027-01-13");
    expect(aujourdhui(new Date("2027-01-04T10:00:00Z"))).toBe("2027-01-04");
    vi.stubEnv("DATE_SIMULEE", "13/01/2027");
    expect(aujourdhui()).not.toBe("13/01/2027");
  });
  it("keeps the same day through the database format", () => {
    for (const jour of ["2027-01-01", "2027-03-28", "2028-02-29", "2027-12-31"]) expect(depuisBase(versBase(jour))).toBe(jour);
  });
  it("refuses impossible days", () => {
    expect(estJour("2027-02-29")).toBe(false);
    expect(estJour("04/01/2027")).toBe(false);
    expect(() => versBase("2027-13-01")).toThrow();
  });
  it("accepts from the user only years that make sense", () => {
    expect(["2000-01-01", "2099-12-31"].map(estJourSaisi)).toEqual([true, true]);
    expect(["1999-12-31", "2100-01-01", "9999-12-31", "0027-01-04", "2027-02-29"].map(estJourSaisi)).toEqual([false, false, false, false, false]);
  });
  it("formats in French", () => {
    expect(formatJour("2027-01-04")).toBe("04/01/2027");
    expect(formatJourLong("2027-01-04")).toBe("lundi 4 janvier 2027");
  });
});
