import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiOriginIsSame, readJsonLimited, requireRecentAdminMfa } from "@/lib/auth";
import { getAppBaseUrl, sendPackApprovedEmail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("grant"), studentId: z.string().cuid(), days: z.number().int().min(1).max(365) }),
  z.object({ action: z.literal("suspend"), studentId: z.string().cuid() }),
  z.object({ action: z.literal("revoke"), studentId: z.string().cuid() }),
  z.object({ action: z.literal("disable"), studentId: z.string().cuid() }),
  z.object({ action: z.literal("enable"), studentId: z.string().cuid() }),
]);

export async function POST(request: NextRequest) {
  if (!apiOriginIsSame(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  const auth = await requireRecentAdminMfa();
  if (auth.response) return auth.response;
  let raw: unknown;
  try { raw = await readJsonLimited(request, 4000); } catch (error) { return NextResponse.json({ error: "Check the action and try again." }, { status: error instanceof RangeError ? 413 : 400 }); }
  const parsed = Action.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid access action." }, { status: 400 });
  const student = await prisma.user.findFirst({
    where: { id: parsed.data.studentId, role: "STUDENT" },
    select: { id: true, email: true, displayName: true, disabledAt: true },
  });
  if (!student) return NextResponse.json({ error: "Student was not found." }, { status: 404 });
  const now = new Date();

  if (parsed.data.action === "disable" || parsed.data.action === "enable") {
    const disabledAt = parsed.data.action === "disable" ? now : null;
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: student.id }, data: { disabledAt } });
      if (disabledAt) {
        await tx.session.deleteMany({ where: { userId: student.id } });
      }
      await tx.auditEvent.create({
        data: {
          actorId: auth.actor.id,
          action: disabledAt ? "STUDENT_DISABLED" : "STUDENT_ENABLED",
          entityType: "User",
          entityId: student.id,
        },
      });
    });
    return NextResponse.json({ ok: true, disabledAt });
  }

  if (parsed.data.action === "grant") {
    const grantDays = parsed.data.days;
    const { created: grant, extended } = await prisma.$transaction(async (tx) => {
      const existing = await tx.accessGrant.findFirst({
        where: { studentId: student.id, status: "ACTIVE", expiresAt: { gt: now } },
        orderBy: { expiresAt: "desc" },
        select: { id: true, expiresAt: true },
      });
      const baseDate = existing && existing.expiresAt > now ? existing.expiresAt : now;
      const newExpiresAt = new Date(baseDate.getTime() + grantDays * 86_400_000);
      await tx.accessGrant.updateMany({ where: { studentId: student.id, status: "ACTIVE" }, data: { status: "REVOKED" } });
      const created = await tx.accessGrant.create({
        data: { studentId: student.id, startsAt: now, expiresAt: newExpiresAt, changedById: auth.actor.id },
      });
      await tx.auditEvent.create({
        data: {
          actorId: auth.actor.id,
          action: existing ? "ACCESS_EXTENDED" : "ACCESS_GRANTED",
          entityType: "AccessGrant",
          entityId: created.id,
          details: {
            studentId: student.id,
            daysAdded: grantDays,
            extendedFrom: existing?.expiresAt.toISOString() ?? null,
            expiresAt: created.expiresAt.toISOString(),
          },
        },
      });
      return { created, extended: Boolean(existing) };
    });

    const emailResult = await sendPackApprovedEmail({
      to: student.email,
      displayName: student.displayName,
      days: grantDays,
      expiresAt: grant.expiresAt,
      extended,
      appUrl: getAppBaseUrl(),
    });
    if (!emailResult.sent && emailResult.reason === "PROVIDER_ERROR") {
      console.error("Pack approval email failed:", emailResult.error);
    }

    return NextResponse.json({
      ok: true,
      grant,
      emailSent: emailResult.sent,
      emailReason: emailResult.sent ? null : emailResult.reason,
    });
  }

  const grant = await prisma.accessGrant.findFirst({ where: { studentId: student.id, status: "ACTIVE" }, orderBy: { createdAt: "desc" } });
  if (!grant) return NextResponse.json({ error: "No active access grant was found." }, { status: 404 });
  const status = parsed.data.action === "suspend" ? "SUSPENDED" : "REVOKED";
  await prisma.$transaction([
    prisma.accessGrant.update({ where: { id: grant.id }, data: { status, changedById: auth.actor.id } }),
    prisma.auditEvent.create({ data: { actorId: auth.actor.id, action: status === "SUSPENDED" ? "ACCESS_SUSPENDED" : "ACCESS_REVOKED", entityType: "AccessGrant", entityId: grant.id, details: { studentId: student.id } } }),
  ]);
  return NextResponse.json({ ok: true, status });
}
