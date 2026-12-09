import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiOriginIsSame, readJsonLimited, requireActor } from "@/lib/auth";
import { buildStarterSchedule, isValidPlainDate } from "@/lib/planner-dates";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const PlanSettingsSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save_settings"),
    title: z.string().trim().min(2).max(120),
    startDate: z.string().refine(isValidPlainDate, "Choose a valid start date."),
    totalDays: z.number().int().min(1).max(180),
    dailyHours: z.number().min(0.5).max(16),
    autoFill: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("copy_day"),
    fromDay: z.number().int().min(1).max(180),
    scope: z.enum(["next", "all"]),
  }),
  z.object({
    action: z.literal("clear_day"),
    dayNumber: z.number().int().min(1).max(180),
  }),
  z.object({
    action: z.literal("clear_all"),
  }),
]);

async function loadSerializedPlan(studentId: string) {
  const plan = await prisma.studyPlan.findUnique({
    where: { studentId },
    include: {
      tasks: {
        orderBy: [{ dayNumber: "asc" }, { position: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  if (!plan) return null;
  return {
    id: plan.id,
    title: plan.title,
    startDate: plan.startDate,
    totalDays: plan.totalDays,
    dailyHours: plan.dailyHours,
    tasks: plan.tasks.map((task) => ({
      id: task.id,
      dayNumber: task.dayNumber,
      timeSlot: task.timeSlot,
      title: task.title,
      subject: task.subject,
      completed: task.completed,
      position: task.position,
    })),
  };
}

export async function GET() {
  const auth = await requireActor();
  if (auth.response) return auth.response;

  const plan = await loadSerializedPlan(auth.actor.id);
  return NextResponse.json({ plan }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  }
  const auth = await requireActor();
  if (auth.response) return auth.response;

  let raw: unknown;
  try {
    raw = await readJsonLimited(request, 16_384);
  } catch (error) {
    return NextResponse.json(
      { error: "Study plan payload could not be read." },
      { status: error instanceof RangeError ? 413 : 400 },
    );
  }

  const parsed = PlanSettingsSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check your study plan values and try again." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  if (data.action === "save_settings") {
    const plan = await prisma.studyPlan.upsert({
      where: { studentId: auth.actor.id },
      create: {
        studentId: auth.actor.id,
        title: data.title,
        startDate: data.startDate,
        totalDays: data.totalDays,
        dailyHours: data.dailyHours,
      },
      update: {
        title: data.title,
        startDate: data.startDate,
        totalDays: data.totalDays,
        dailyHours: data.dailyHours,
      },
      select: { id: true },
    });

    if (data.autoFill) {
      const starter = buildStarterSchedule(data.dailyHours, data.totalDays);
      await prisma.$transaction([
        prisma.studyPlanTask.deleteMany({ where: { planId: plan.id } }),
        prisma.studyPlanTask.createMany({
          data: starter.map((item) => ({
            planId: plan.id,
            dayNumber: item.dayNumber,
            timeSlot: item.timeSlot,
            title: item.title,
            subject: item.subject,
            completed: false,
            position: item.position,
          })),
        }),
      ]);
    }

    const updated = await loadSerializedPlan(auth.actor.id);
    return NextResponse.json({ plan: updated }, { headers: { "Cache-Control": "no-store" } });
  }

  const existing = await prisma.studyPlan.findUnique({
    where: { studentId: auth.actor.id },
    include: { tasks: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Create your study plan first." }, { status: 404 });
  }

  if (data.action === "copy_day") {
    const sourceTasks = existing.tasks
      .filter((task) => task.dayNumber === data.fromDay)
      .sort((a, b) => a.position - b.position);
    if (!sourceTasks.length) {
      return NextResponse.json({ error: `Day ${data.fromDay} has no tasks to copy yet.` }, { status: 400 });
    }
    const targetDays: number[] = [];
    if (data.scope === "next") {
      if (data.fromDay + 1 <= existing.totalDays) targetDays.push(data.fromDay + 1);
    } else {
      for (let day = data.fromDay + 1; day <= existing.totalDays; day += 1) {
        targetDays.push(day);
      }
    }
    if (!targetDays.length) {
      return NextResponse.json({ error: "There are no remaining days after this day." }, { status: 400 });
    }

    await prisma.$transaction([
      prisma.studyPlanTask.deleteMany({
        where: { planId: existing.id, dayNumber: { in: targetDays } },
      }),
      prisma.studyPlanTask.createMany({
        data: targetDays.flatMap((dayNumber) =>
          sourceTasks.map((task, idx) => ({
            planId: existing.id,
            dayNumber,
            timeSlot: task.timeSlot,
            title: task.title,
            subject: task.subject,
            completed: false,
            position: idx,
          })),
        ),
      }),
    ]);
  } else if (data.action === "clear_day") {
    await prisma.studyPlanTask.deleteMany({
      where: { planId: existing.id, dayNumber: data.dayNumber },
    });
  } else if (data.action === "clear_all") {
    await prisma.studyPlanTask.deleteMany({
      where: { planId: existing.id },
    });
  }

  const updated = await loadSerializedPlan(auth.actor.id);
  return NextResponse.json({ plan: updated }, { headers: { "Cache-Control": "no-store" } });
}
