import { NextRequest } from "next/server";
import { handleChapterQuestions } from "@/lib/chapter-api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleChapterQuestions(request, "English", [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 14, 15]);
}
