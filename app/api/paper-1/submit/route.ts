import { NextRequest } from "next/server";
import { handleFullPaperSubmit } from "@/lib/full-mock-api";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleFullPaperSubmit(request, "Paper 1");
}
