// The built-in admin account. It has no database record: it signs in under a
// fixed login name with a password that lives only in the server's settings.
import crypto from "crypto";

export const ADMIN_LOGIN = "admin";
/** A shorter configured password is treated as not configured at all. */
export const MIN_ADMIN_PASSWORD_LENGTH = 12;

/**
 * Whether these credentials are the admin's. `configuredPassword` is the
 * ADMIN_PASSWORD setting; while it is missing or too short nobody can sign in
 * as admin, so a forgotten setting can never leave the door open.
 */
export function isAdminLogin(
  login: string,
  password: string,
  configuredPassword: string | undefined,
): boolean {
  if (login !== ADMIN_LOGIN) return false;
  if (!configuredPassword || configuredPassword.length < MIN_ADMIN_PASSWORD_LENGTH) return false;
  // Hashed first so both sides have the same length, then compared in constant
  // time: response timing must not hint at the password.
  const digest = (value: string) => crypto.createHash("sha256").update(value).digest();
  return crypto.timingSafeEqual(digest(password), digest(configuredPassword));
}
