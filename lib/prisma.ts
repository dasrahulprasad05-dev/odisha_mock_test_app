import dns from "node:dns";
import net from "node:net";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

dns.setDefaultResultOrder("ipv4first");

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createIpv4Socket() {
  const socket = new net.Socket();
  const originalConnect = socket.connect.bind(socket);
  socket.connect = ((portOrOptions: unknown, hostOrListener?: unknown, listener?: unknown) => {
    if (typeof portOrOptions === "number" && typeof hostOrListener === "string") {
      return originalConnect(
        { port: portOrOptions, host: hostOrListener, family: 4 },
        typeof listener === "function" ? (listener as () => void) : undefined,
      );
    }
    return (originalConnect as (...args: unknown[]) => net.Socket)(portOrOptions, hostOrListener, listener);
  }) as typeof socket.connect;
  return socket;
}

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to connect to PostgreSQL.");
  }
  const maxConnections = Number(process.env.PG_POOL_MAX ?? 10);
  const adapter = new PrismaPg({
    connectionString,
    max: Number.isFinite(maxConnections) && maxConnections > 0 ? maxConnections : 10,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 20_000,
    stream: createIpv4Socket,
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
