import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";
export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const students = await prisma.user.findMany({ where: { role: "STUDENT" }, orderBy: { createdAt: "desc" }, take: 500, select: { id: true, email: true, displayName: true, disabledAt: true, createdAt: true, accessGrants: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, startsAt: true, expiresAt: true, status: true } } } });
  return NextResponse.json({ students }, { headers: { "Cache-Control": "no-store" } });
}
