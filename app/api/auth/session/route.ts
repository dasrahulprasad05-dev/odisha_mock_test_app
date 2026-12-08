import { NextResponse } from "next/server";
import { getActor, getPackSummary } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const actor = await getActor();
  if (!actor) {
    return NextResponse.json({ user: null }, { headers: { "Cache-Control": "no-store" } });
  }
  const pack = actor.role === "ADMIN"
    ? { active: true, status: "ADMIN", expiresAt: null }
    : await getPackSummary(actor.id);
  return NextResponse.json(
    {
      user: {
        id: actor.id,
        email: actor.email,
        displayName: actor.displayName,
        role: actor.role,
        pack,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
