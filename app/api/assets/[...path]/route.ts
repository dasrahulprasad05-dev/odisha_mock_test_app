import { NextResponse } from "next/server";
import { actorHasActivePack, getActor } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const allowedPath =
  /^(?:question-images\/full-mocks\/day-\d{2}\/paper-[12]-q\d{3}|question-images\/full-mocks\/mixed\/mock-\d{2}-q\d{3}|question-images\/math\/chapter-\d{2}\/set-\d{2}|question-images\/reasoning\/chapter-\d{2}\/q\d{3})\.png$/;

export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await context.params;
  const key = segments.join("/");
  if (!allowedPath.test(key)) return new NextResponse("Not found", { status: 404 });

  const actor = await getActor();
  const hasFullAccess = actor ? await actorHasActivePack(actor) : false;

  const etag = `"${key}"`;
  if (hasFullAccess && request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, max-age=604800, immutable",
      },
    });
  }

  const dbAsset = hasFullAccess
    ? await prisma.questionAsset.findFirst({
        where: { storageKey: key, data: { not: null } },
        select: { data: true, mimeType: true },
      })
    : await prisma.questionAsset.findFirst({
        where: {
          storageKey: key,
          data: { not: null },
          question: {
            position: { lte: 5 },
            test: { status: "PUBLISHED", category: "CHAPTER_WISE" },
          },
        },
        select: { data: true, mimeType: true },
      });

  if (!dbAsset?.data) {
    if (!actor && !hasFullAccess) {
      return NextResponse.json({ error: "Sign in or activate your pack to view full test assets." }, { status: 401 });
    }
    return new NextResponse("Not found", { status: 404 });
  }

  return new NextResponse(new Uint8Array(dbAsset.data), {
    headers: {
      "Content-Type": dbAsset.mimeType || "image/png",
      ETag: etag,
      "Cache-Control": hasFullAccess ? "private, max-age=604800, immutable" : "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
