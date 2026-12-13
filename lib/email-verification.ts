import { randomBytes } from "node:crypto";
import { hashOpaqueToken } from "@/lib/auth";
import { sendVerificationEmail, type MailSendResult } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

const VERIFY_TTL_HOURS = 24;

/** Issue a single-use 24-hour verification token and email the activation link. */
export async function issueStudentVerificationEmail(params: {
  userId: string;
  email: string;
  displayName: string;
  baseUrl: string;
}): Promise<MailSendResult> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashOpaqueToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + VERIFY_TTL_HOURS * 60 * 60_000);

  await prisma.$transaction([
    prisma.emailToken.deleteMany({
      where: {
        OR: [
          { userId: params.userId, purpose: "EMAIL_VERIFICATION", usedAt: null },
          { expiresAt: { lte: now } },
        ],
      },
    }),
    prisma.emailToken.create({
      data: {
        userId: params.userId,
        purpose: "EMAIL_VERIFICATION",
        tokenHash,
        expiresAt,
      },
    }),
  ]);

  const verifyUrl = `${params.baseUrl.replace(/\/+$/, "")}/api/auth/verify-email?token=${encodeURIComponent(token)}`;
  return sendVerificationEmail({
    to: params.email,
    displayName: params.displayName,
    verifyUrl,
  });
}
