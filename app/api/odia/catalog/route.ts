import { NextResponse } from "next/server";
import { getOdiaBank } from "@/lib/odia-bank";

export const dynamic = "force-dynamic";

export async function GET() {
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "Student access is not configured yet." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const bank = await getOdiaBank();
  return NextResponse.json({ status: bank.status, chapters: bank.chapters }, { headers: { "Cache-Control": "no-store" } });
}
