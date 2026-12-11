import { NextRequest } from "next/server";
import { handleChapterSubmit } from "@/lib/chapter-api";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleChapterSubmit(request, "English", [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 14, 15]);
}
