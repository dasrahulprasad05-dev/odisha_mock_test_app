import { NextRequest } from "next/server";
import { handleChapterQuestions } from "@/lib/chapter-api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleChapterQuestions(request, "Odia", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20, 21, 22]);
}
