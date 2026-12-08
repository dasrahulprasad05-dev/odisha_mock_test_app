import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const latest = await prisma.supportMessage.findMany({ distinct: ["studentId"], orderBy: { createdAt: "desc" }, select: { studentId: true, body: true, createdAt: true } });
  const students = await prisma.user.findMany({ where: { id: { in: latest.map((row) => row.studentId) }, role: "STUDENT" }, select: { id: true, displayName: true, email: true } });
  const unread = await prisma.supportMessage.groupBy({ by: ["studentId"], where: { studentId: { in: latest.map((row) => row.studentId) }, readAt: null, sender: { role: "STUDENT" } }, _count: { _all: true } });
  const unreadByStudent = new Map(unread.map((row) => [row.studentId, row._count._all]));
  const studentById = new Map(students.map((student) => [student.id, student]));
  return NextResponse.json({ conversations: latest.flatMap((row) => {
    const student = studentById.get(row.studentId);
    return student ? [{ ...student, latestMessage: row.body, latestAt: row.createdAt, unreadCount: unreadByStudent.get(row.studentId) ?? 0 }] : [];
  }) }, { headers: { "Cache-Control": "no-store" } });
}
