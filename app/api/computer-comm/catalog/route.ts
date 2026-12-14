import { handleChapterCatalog } from "@/lib/chapter-api";

export const dynamic = "force-dynamic";

export async function GET() {
  return handleChapterCatalog("Computer (Communication Constable)");
}
