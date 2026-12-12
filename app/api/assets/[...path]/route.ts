import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireStudentPack } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const allowedPath =
  /^(?:question-images\/full-mocks\/day-\d{2}\/paper-[12]-q\d{3}|question-images\/full-mocks\/mixed\/mock-\d{2}-q\d{3}|question-images\/math\/chapter-\d{2}\/set-\d{2}|question-images\/reasoning\/chapter-\d{2}\/q\d{3})\.png$/;

export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;

  const { path: segments } = await context.params;
  const key = segments.join("/");
  if (!allowedPath.test(key)) return new NextResponse("Not found", { status: 404 });

  const etag = `"${key}"`;
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, max-age=604800, immutable",
      },
    });
  }

  const dbAsset = await prisma.questionAsset.findFirst({
    where: { storageKey: key, data: { not: null } },
    select: { data: true, mimeType: true },
  });

  if (dbAsset?.data) {
    return new NextResponse(new Uint8Array(dbAsset.data), {
      headers: {
        "Content-Type": dbAsset.mimeType || "image/png",
        ETag: etag,
        "Cache-Control": "private, max-age=604800, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  try {
    const image = await readFile(path.join(process.cwd(), "private-data", key));
    return new NextResponse(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/png",
        ETag: etag,
        "Cache-Control": "private, max-age=604800, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
