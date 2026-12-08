export type AccessGrant = {
  startsAt: Date;
  expiresAt: Date;
  status: "ACTIVE" | "SUSPENDED" | "REVOKED";
};

/** Use from server-only code before listing, starting, resuming, or submitting any test. */
export function hasActiveTestPack(grants: AccessGrant[], now = new Date()): boolean {
  return grants.some((grant) =>
    grant.status === "ACTIVE" && grant.startsAt <= now && grant.expiresAt > now
  );
}
