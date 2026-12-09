import { NextRequest } from "next/server";
import { handleFullPaperQuestions } from "@/lib/full-mock-api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleFullPaperQuestions(request, "Paper 1");
}
