import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  const authSecret = process.env.AUTH_SECRET ?? "";
  const env = {
    databaseUrlSet: Boolean(databaseUrl),
    databaseUrlHasQuotes: databaseUrl.startsWith('"') || databaseUrl.endsWith('"'),
    authSecretReady: authSecret.length >= 32 && !authSecret.startsWith("replace-with-"),
    appUrlSet: Boolean(process.env.APP_URL),
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { status: "ok", app: "odisha-prep", database: "ok", env },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String((error as { code?: unknown }).code) : undefined;
    const name = error instanceof Error ? error.name : "Error";
    const rawMsg = error instanceof Error ? error.message : "";
    const safeMsg = rawMsg.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]").slice(0, 180);
    return NextResponse.json(
      { status: "degraded", app: "odisha-prep", database: "error", errorName: name, errorCode: code, errorMessage: safeMsg, env },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
