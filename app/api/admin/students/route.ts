import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const pageRaw = Number(request.nextUrl.searchParams.get("page") ?? "1");
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
  const pageSize = 100;
  const where = {
    role: "STUDENT" as const,
    ...(q
      ? {
          OR: [
            { email: { contains: q, mode: "insensitive" as const } },
            { displayName: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const [total, students] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        email: true,
        displayName: true,
        disabledAt: true,
        createdAt: true,
        accessGrants: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true, startsAt: true, expiresAt: true, status: true },
        },
      },
    }),
  ]);
  return NextResponse.json({ students, total, page, pageSize }, { headers: { "Cache-Control": "no-store" } });
}
