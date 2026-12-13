import type { Prisma } from "@/generated/prisma/client";

export async function grantStudentAccessTx(
  tx: Prisma.TransactionClient,
  params: {
    studentId: string;
    adminId: string;
    days: number;
    requestId?: string;
    now?: Date;
  },
) {
  const now = params.now ?? new Date();
  const existing = await tx.accessGrant.findFirst({
    where: { studentId: params.studentId, status: "ACTIVE", expiresAt: { gt: now } },
    orderBy: { expiresAt: "desc" },
    select: { id: true, expiresAt: true },
  });
  const baseDate = existing && existing.expiresAt > now ? existing.expiresAt : now;
  const newExpiresAt = new Date(baseDate.getTime() + params.days * 86_400_000);

  await tx.accessGrant.updateMany({
    where: { studentId: params.studentId, status: "ACTIVE" },
    data: { status: "REVOKED" },
  });

  const created = await tx.accessGrant.create({
    data: {
      studentId: params.studentId,
      requestId: params.requestId,
      startsAt: now,
      expiresAt: newExpiresAt,
      changedById: params.adminId,
    },
  });

  await tx.auditEvent.create({
    data: {
      actorId: params.adminId,
      action: existing ? "ACCESS_EXTENDED" : "ACCESS_GRANTED",
      entityType: "AccessGrant",
      entityId: created.id,
      details: {
        studentId: params.studentId,
        requestId: params.requestId ?? null,
        daysAdded: params.days,
        extendedFrom: existing?.expiresAt.toISOString() ?? null,
        expiresAt: created.expiresAt.toISOString(),
      },
    },
  });

  return { created, extended: Boolean(existing) };
}
