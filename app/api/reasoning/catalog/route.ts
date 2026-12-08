import { NextResponse } from "next/server";
import { getReasoningBank } from "@/lib/reasoning-bank";

export const dynamic = "force-dynamic";

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Student access is not configured yet." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const bank = await getReasoningBank();
  return NextResponse.json({
    status: bank.status,
    chapters: bank.chapters.map(({ chapterNo, chapter, total, bookQuestionsImported, originalQuestionsAdded }) => ({
      chapterNo, chapter, total, bookQuestionsImported, originalQuestionsAdded,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}
