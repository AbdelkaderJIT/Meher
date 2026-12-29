import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { urlVerifiee } from "./url-base";

function creerClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  return new PrismaClient({
    // The standard "pg" driver: the app is one long-running server, not serverless functions.
    adapter: new PrismaPg({ connectionString: urlVerifiee(url) }),
    // Longer than the defaults (2 s and 5 s): online, the database is at another
    // provider and may need a moment to wake up.
    transactionOptions: { maxWait: 10_000, timeout: 30_000 },
  });
}

const global_ = globalThis as unknown as { prisma?: PrismaClient };

// Created on first use, so "next build" works without a database, and kept
// across hot reloads in development.
export function db(): PrismaClient {
  return (global_.prisma ??= creerClient());
}
