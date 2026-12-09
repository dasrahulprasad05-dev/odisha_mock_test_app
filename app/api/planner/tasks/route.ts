import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiOriginIsSame, readJsonLimited, requireActor } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const CreateTaskSchema = z.object({
  dayNumber: z.number().int().min(1).max(180),
  timeSlot: z.string().trim().min(1).max(60),
  title: z.string().trim().min(1).max(280),
  subject: z.string().trim().max(60).nullable().optional(),
});

const PatchTaskSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle"),
    taskId: z.string().cuid(),
    completed: z.boolean(),
  }),
  z.object({
    action: z.literal("edit"),
    taskId: z.string().cuid(),
    timeSlot: z.string().trim().min(1).max(60),
    title: z.string().trim().min(1).max(280),
    subject: z.string().trim().max(60).nullable().optional(),
  }),
  z.object({
    action: z.literal("mark_day"),
    dayNumber: z.number().int().min(1).max(180),
    completed: z.boolean(),
  }),
]);

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  const auth = await requireActor();
  if (auth.response) return auth.response;

  let raw: unknown;
  try {
    raw = await readJsonLimited(request, 8192);
  } catch (error) {
    return NextResponse.json(
      { error: "Task data could not be read." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const parsed = CreateTaskSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check your task time and description." },
      { status: 400 },
    );
  }

  const plan = await prisma.studyPlan.findUnique({
    where: { studentId: auth.actor.id },
    select: { id: true, totalDays: true },
  });
  if (!plan) {
    return NextResponse.json({ error: "Save your study schedule dates first." }, { status: 404 });
  }
  if (parsed.data.dayNumber > plan.totalDays) {
    return NextResponse.json({ error: "Selected day is outside your current study plan." }, { status: 400 });
  }

  const last = await prisma.studyPlanTask.findFirst({
    where: { planId: plan.id, dayNumber: parsed.data.dayNumber },
    orderBy: { position: "desc" },
    select: { position: true },
  });

  const created = await prisma.studyPlanTask.create({
    data: {
      planId: plan.id,
      dayNumber: parsed.data.dayNumber,
      timeSlot: parsed.data.timeSlot,
      title: parsed.data.title,
      subject: parsed.data.subject || null,
      completed: false,
      position: (last?.position ?? -1) + 1,
    },
  });

  return NextResponse.json({ task: created }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  const auth = await requireActor();
  if (auth.response) return auth.response;

  let raw: unknown;
  try {
    raw = await readJsonLimited(request, 8192);
  } catch (error) {
    return NextResponse.json(
      { error: "Task update could not be read." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const parsed = PatchTaskSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid task update." }, { status: 400 });
  }

  if (parsed.data.action === "mark_day") {
    const plan = await prisma.studyPlan.findUnique({
      where: { studentId: auth.actor.id },
      select: { id: true },
    });
    if (!plan) return NextResponse.json({ error: "Study plan not found." }, { status: 404 });

    await prisma.studyPlanTask.updateMany({
      where: { planId: plan.id, dayNumber: parsed.data.dayNumber },
      data: { completed: parsed.data.completed },
    });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  const existing = await prisma.studyPlanTask.findUnique({
    where: { id: parsed.data.taskId },
    include: { plan: { select: { studentId: true } } },
  });
  if (!existing || existing.plan.studentId !== auth.actor.id) {
    return NextResponse.json({ error: "Task was not found." }, { status: 404 });
  }

  if (parsed.data.action === "toggle") {
    const task = await prisma.studyPlanTask.update({
      where: { id: existing.id },
      data: { completed: parsed.data.completed },
    });
    return NextResponse.json({ task }, { headers: { "Cache-Control": "no-store" } });
  }

  const task = await prisma.studyPlanTask.update({
    where: { id: existing.id },
    data: {
      timeSlot: parsed.data.timeSlot,
      title: parsed.data.title,
      subject: parsed.data.subject || null,
    },
  });
  return NextResponse.json({ task }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  const auth = await requireActor();
  if (auth.response) return auth.response;

  const taskId = request.nextUrl.searchParams.get("id")?.trim() ?? "";
  if (!taskId) {
    return NextResponse.json({ error: "Missing task ID." }, { status: 400 });
  }

  const existing = await prisma.studyPlanTask.findUnique({
    where: { id: taskId },
    include: { plan: { select: { studentId: true } } },
  });
  if (!existing || existing.plan.studentId !== auth.actor.id) {
    return NextResponse.json({ error: "Task was not found." }, { status: 404 });
  }

  await prisma.studyPlanTask.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
