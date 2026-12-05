// Private classes: kept off every class list and found only through the
// teacher's invite link, which carries the class's invite code. No database.
import { randomBytes, timingSafeEqual } from "crypto";

/** A fresh invite code: 16 random bytes, safe in a URL. */
export function newInviteCode(): string {
  return randomBytes(16).toString("base64url");
}

/** Whether `code` is this class's invite code. Compared in constant time. */
export function inviteMatches(cls: { inviteCode?: string | null }, code: string | null | undefined): boolean {
  if (!cls.inviteCode || !code) return false;
  const a = Buffer.from(cls.inviteCode);
  const b = Buffer.from(code);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * The Mongo condition for classes a list may show: every public class, the
 * private ones the viewer is already in, and the one their invite code opens.
 */
export function listedClassCondition(viewerId?: string | null, inviteCode?: string | null): Record<string, unknown> {
  const or: Record<string, unknown>[] = [{ isPrivate: { $ne: true } }];
  if (viewerId) or.push({ enrolledStudents: viewerId });
  if (inviteCode) or.push({ inviteCode });
  return { $or: or };
}

/** Whether a viewer may see a private class's details or enrol in it. */
export function canSeeClass(
  cls: { isPrivate?: boolean; inviteCode?: string | null; teacherId: { toString(): string }; enrolledStudents: { toString(): string }[] },
  viewer: { id: string; role?: string } | null | undefined,
  inviteCode: string | null | undefined,
): boolean {
  if (!cls.isPrivate) return true;
  if (inviteMatches(cls, inviteCode)) return true;
  if (!viewer) return false;
  if (viewer.role === "admin" || cls.teacherId.toString() === viewer.id) return true;
  return cls.enrolledStudents.some((id) => id.toString() === viewer.id);
}
