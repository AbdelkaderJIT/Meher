import { describe, expect, it } from "vitest";
import { urlDirecte, urlVerifiee } from "@/lib/url-base";

const POOL = "postgresql://proprietaire:secret@ep-nom-1234-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require";
const DIRECTE = "postgresql://proprietaire:secret@ep-nom-1234.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require";
const LOCALE = "postgresql://chaudiere:chaudiere_local@localhost:5433/chaudiere_test";

describe("the address used to change the tables", () => {
  it("is the same Neon database without its connection pooler", () => {
    expect(urlDirecte(POOL)).toBe(DIRECTE);
    expect(urlDirecte(DIRECTE)).toBe(DIRECTE);
  });

  it("is the given address for any other database, so tests never reach another one", () => {
    expect(urlDirecte(LOCALE)).toBe(LOCALE);
    expect(urlDirecte("postgresql://a:b@mon-pooler.exemple.tn/base")).toBe("postgresql://a:b@mon-pooler.exemple.tn/base");
    expect(urlDirecte("")).toBe(""); // "prisma generate" runs without a database
  });
});

describe("the address used by the application", () => {
  it("asks for the certificate of a Neon server to be checked", () => {
    expect(urlVerifiee(POOL)).toBe(POOL.replace("sslmode=require", "sslmode=verify-full"));
    expect(urlVerifiee(LOCALE)).toBe(LOCALE);
  });
});
