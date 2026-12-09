import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiOriginIsSame, readJsonLimited, requireActor } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const ResetSchema = z.object({
  testId: z.string().cuid(),
});

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  const auth = await requireActor();
  if (auth.response) return auth.response;

  let raw: unknown;
  try {
    raw = await readJsonLimited(request, 2048);
  } catch (error) {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const parsed = ResetSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Select a valid test to reset." }, { status: 400 });
  }

  const test = await prisma.test.findUnique({
    where: { id: parsed.data.testId },
    select: { id: true, title: true },
  });
  if (!test) {
    return NextResponse.json({ error: "Test not found." }, { status: 404 });
  }

  const deleted = await prisma.attempt.deleteMany({
    where: {
      studentId: auth.actor.id,
      testId: test.id,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      clearedAttempts: deleted.count,
      testTitle: test.title,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
