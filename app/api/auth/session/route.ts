import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth";
export const dynamic = "force-dynamic";
export async function GET() {
  const actor = await getActor();
  return NextResponse.json({ user: actor ? { id: actor.id, email: actor.email, displayName: actor.displayName, role: actor.role } : null }, { headers: { "Cache-Control": "no-store" } });
}
