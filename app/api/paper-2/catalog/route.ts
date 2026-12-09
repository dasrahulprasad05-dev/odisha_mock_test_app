import { handleFullPaperCatalog } from "@/lib/full-mock-api";

export const dynamic = "force-dynamic";

export async function GET() {
  return handleFullPaperCatalog("Paper 2");
}
