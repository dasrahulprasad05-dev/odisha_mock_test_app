import "dotenv/config";
import { randomBytes } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { encryptTotpSecret, hashPassword } from "../lib/auth.js";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32(data: Buffer) {
  let output = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of data) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) { output += alphabet[(buffer >> (bits - 5)) & 31]; bits -= 5; buffer &= (1 << bits) - 1; }
  }
  if (bits) output += alphabet[(buffer << (5 - bits)) & 31];
  return output;
}

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const displayName = process.env.ADMIN_DISPLAY_NAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !displayName || !password || password.length < 16) throw new Error("Set ADMIN_EMAIL, ADMIN_DISPLAY_NAME, and a unique ADMIN_PASSWORD of at least 16 characters.");
  const prior = await prisma.user.findUnique({ where: { email } });
  if (prior) throw new Error("That email is already registered. Choose a new admin email; this command only creates the initial administrator.");
  if (await prisma.user.count({ where: { role: "ADMIN" } })) throw new Error("An administrator already exists. Initial setup is one-time; use a controlled recovery process to add another.");
  const secret = base32(randomBytes(20));
  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({ data: { email, displayName, passwordHash, role: "ADMIN", totpSecretEncrypted: encryptTotpSecret(secret) } });
  const label = encodeURIComponent(`Odisha Prep:${email}`);
  const issuer = encodeURIComponent("Odisha Prep");
  console.log(`Administrator ready: ${user.email}`);
  console.log("Add this account to an authenticator app before signing in:");
  console.log(`otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`);
  console.log("The setup secret is shown once. Keep it private and do not share it in chat.");
}

main().catch((error) => { console.error(error instanceof Error ? error.message : "Could not create administrator."); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
