import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

function creerClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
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
