import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiOriginIsSame, authThrottleKey, getActor, readJsonLimited, recordThrottleFailure, throttleBlocked } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
const MessageInput = z.object({ body: z.string().trim().min(1).max(4000), studentId: z.string().cuid().optional() });

export async function GET(request: NextRequest) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Sign in to open Support." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const requestedStudent = request.nextUrl.searchParams.get("studentId");
  const markRead = request.nextUrl.searchParams.get("markRead") !== "0";
  let studentId = actor.id;
  if (actor.role === "ADMIN") {
    if (!requestedStudent) return NextResponse.json({ error: "Choose a student conversation." }, { status: 400 });
    const student = await prisma.user.findFirst({ where: { id: requestedStudent, role: "STUDENT" }, select: { id: true } });
    if (!student) return NextResponse.json({ error: "That conversation was not found." }, { status: 404 });
    studentId = student.id;
  } else if (requestedStudent && requestedStudent !== actor.id) {
    return NextResponse.json({ error: "You can only open your own conversation." }, { status: 403 });
  }
  if (markRead) {
    await prisma.supportMessage.updateMany({ where: { studentId, senderId: { not: actor.id }, readAt: null }, data: { readAt: new Date() } });
  }
  const messages = await prisma.supportMessage.findMany({ where: { studentId }, orderBy: { createdAt: "desc" }, take: 500, include: { sender: { select: { id: true, displayName: true, role: true } } } });
  return NextResponse.json({ studentId, messages: messages.reverse().map(({ id, body, createdAt, senderId, sender }) => ({ id, body, createdAt, senderId, senderName: sender.displayName, senderRole: sender.role })) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 6000) return NextResponse.json({ error: "Message is too large." }, { status: 413 });
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Sign in to send a message." }, { status: 401 });
  let raw: unknown;
  try { raw = await readJsonLimited(request, 6000); } catch (error) { return NextResponse.json({ error: "Check your message and try again." }, { status: error instanceof RangeError ? 413 : 400 }); }
  const parsed = MessageInput.safeParse(raw);
  if (!parsed.success || parsed.data.body.includes("\u0000")) return NextResponse.json({ error: "Messages must be 1–4,000 characters." }, { status: 400 });
  let studentId = actor.id;
  if (actor.role === "ADMIN") {
    if (!parsed.data.studentId) return NextResponse.json({ error: "Choose a student conversation." }, { status: 400 });
    const student = await prisma.user.findFirst({ where: { id: parsed.data.studentId, role: "STUDENT" }, select: { id: true } });
    if (!student) return NextResponse.json({ error: "That conversation was not found." }, { status: 404 });
    studentId = student.id;
  } else if (parsed.data.studentId && parsed.data.studentId !== actor.id) {
    return NextResponse.json({ error: "You can only message Support about your own account." }, { status: 403 });
  }
  const key = await authThrottleKey(`support:${actor.id}`);
  if (await throttleBlocked(key)) return NextResponse.json({ error: "You are sending messages too quickly. Please wait a minute." }, { status: 429 });
  await recordThrottleFailure(key, 12, 60_000, 60_000);
  const message = await prisma.supportMessage.create({ data: { senderId: actor.id, studentId, body: parsed.data.body }, select: { id: true, body: true, createdAt: true } });
  return NextResponse.json({ message }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
