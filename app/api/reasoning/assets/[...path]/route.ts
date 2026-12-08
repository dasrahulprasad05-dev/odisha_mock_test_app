import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireStudentPack } from "@/lib/auth";

export const dynamic = "force-dynamic";

const allowedPath = /^question-images\/reasoning\/chapter-\d{2}\/book-\d{3}-page-\d{3}-col-[12]\.png$/;

export async function GET(_request: Request, context: { params: Promise<{ path: string[] }> }) {
  if (process.env.NODE_ENV === "production") return new NextResponse("Student access is not configured yet", { status: 503 });
  const auth = await requireStudentPack();
  if (auth.response) return auth.response;
  const { path: segments } = await context.params;
  const key = segments.join("/");
  if (!allowedPath.test(key)) return new NextResponse("Not found", { status: 404 });
  try {
    const image = await readFile(path.join(process.cwd(), "private-data", key));
    return new NextResponse(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
