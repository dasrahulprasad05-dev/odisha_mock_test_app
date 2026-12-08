import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth";
import { getSubjectCatalog } from "@/lib/test-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  const actor = await getActor();
  const isAdmin = actor?.role === "ADMIN";
  const result = await getSubjectCatalog("Reasoning", isAdmin);
  return NextResponse.json(
    {
      status: result.chapters.length ? "READY" : "UNPUBLISHED",
      chapters: result.chapters,
      modes: "modes" in result ? result.modes : { fullAvailable: false, expectedAvailable: false },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
