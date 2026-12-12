import { neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to connect to PostgreSQL.");
  }

  const isNeon = connectionString.includes("neon.tech");
  const defaultPoolMax = isNeon && process.env.PRISMA_DRIVER !== "pg" ? 4 : 10;
  const maxConnections = Number(process.env.PG_POOL_MAX ?? defaultPoolMax);
  const max = Number.isFinite(maxConnections) && maxConnections > 0 ? maxConnections : defaultPoolMax;

  if (isNeon && process.env.PRISMA_DRIVER !== "pg") {
    neonConfig.poolQueryViaFetch = true;
    if (typeof WebSocket !== "undefined") {
      neonConfig.webSocketConstructor = WebSocket;
    }
    const adapter = new PrismaNeon({
      connectionString,
      max,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 10_000,
    });
    return new PrismaClient({ adapter });
  }

  const adapter = new PrismaPg({
    connectionString,
    max,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 20_000,
  });
  return new PrismaClient({ adapter });
}

function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = getPrismaClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
