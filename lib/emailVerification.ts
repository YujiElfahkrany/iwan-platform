// Proving that a new account's email address is real: a short code is emailed
// at signup and has to be typed back in before the account can be used.
import crypto from "crypto";
import { escapeHtml, multilingualEmail } from "@/lib/email";
import { CODE_LENGTH } from "@/lib/emailVerification.shared";

export const CODE_TTL_MS = 15 * 60 * 1000;
/** Wrong tries allowed per code. Six digits and five tries: guessing has a
 *  five-in-a-million chance before a new code is needed. */
export const MAX_CODE_ATTEMPTS = 5;
/** Shortest wait between two emails to the same address. */
export const RESEND_COOLDOWN_MS = 60 * 1000;

/** A fresh code, digits only, leading zeros kept. */
export function generateCode(): string {
  return crypto.randomInt(0, 10 ** CODE_LENGTH).toString().padStart(CODE_LENGTH, "0");
}

/** Codes are stored hashed, so reading the database does not reveal them. */
export function hashCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

/** What the account holds about its current code. */
export interface PendingCode {
  hash?: string | null;
  expiry?: Date | null;
  attempts?: number | null;
}

export type CodeCheck = "ok" | "wrong" | "expired" | "locked";

/**
 * Judges a typed code against the stored one. A missing or timed-out code is
 * "expired", a used-up one "locked"; both need a new email, not another guess.
 */
export function checkCode(pending: PendingCode, typed: string, now: Date): CodeCheck {
  if (!pending.hash || !pending.expiry || pending.expiry.getTime() <= now.getTime()) return "expired";
  if ((pending.attempts ?? 0) >= MAX_CODE_ATTEMPTS) return "locked";
  const given = Buffer.from(hashCode(typed.trim()));
  const stored = Buffer.from(pending.hash);
  // Compared in constant time, so response timing says nothing about the code.
  return given.length === stored.length && crypto.timingSafeEqual(given, stored) ? "ok" : "wrong";
}

/** Whether enough time has passed since the last code email. */
export function canResend(lastSentAt: Date | null | undefined, now: Date): boolean {
  return !lastSentAt || now.getTime() - lastSentAt.getTime() >= RESEND_COOLDOWN_MS;
}

/** The fields to store for a code issued at `now`. */
export function issueCode(now: Date): { code: string; fields: Record<string, unknown> } {
  const code = generateCode();
  return {
    code,
    fields: {
      verifyCodeHash: hashCode(code),
      verifyCodeExpiry: new Date(now.getTime() + CODE_TTL_MS),
      verifyCodeSentAt: now,
      verifyAttempts: 0,
    },
  };
}

/** The email carrying the code, in the platform's three languages. */
export function verificationEmail(name: string, code: string): { subject: string; html: string } {
  const safeName = escapeHtml(name);
  const shown = `<p style="font-size:28px;font-weight:bold;letter-spacing:6px" dir="ltr">${escapeHtml(code)}</p>`;
  const minutes = CODE_TTL_MS / 60000;
  return multilingualEmail({
    suffix: "Iwan Academy",
    ar: {
      subject: "رمز تأكيد البريد الإلكتروني",
      body: `
        <h2>تأكيد بريدك الإلكتروني</h2>
        <p>مرحباً ${safeName}،</p>
        <p>أدخل هذا الرمز لإكمال التسجيل:</p>
        ${shown}
        <p>الرمز صالح لمدة ${minutes} دقيقة. إذا لم تقم بالتسجيل، تجاهل هذه الرسالة.</p>
      `,
    },
    en: {
      subject: "Your email verification code",
      body: `
        <h2>Confirm your email</h2>
        <p>Hi ${safeName},</p>
        <p>Enter this code to finish registering:</p>
        ${shown}
        <p>The code is valid for ${minutes} minutes. If you did not register, ignore this email.</p>
      `,
    },
    ru: {
      subject: "Код подтверждения почты",
      body: `
        <h2>Подтвердите адрес почты</h2>
        <p>Здравствуйте, ${safeName}!</p>
        <p>Введите этот код, чтобы завершить регистрацию:</p>
        ${shown}
        <p>Код действует ${minutes} минут. Если вы не регистрировались, просто проигнорируйте это письмо.</p>
      `,
    },
  });
}
