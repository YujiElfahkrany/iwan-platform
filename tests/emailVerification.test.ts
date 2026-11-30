import { describe, expect, it } from "vitest";
import {
  CODE_TTL_MS,
  MAX_CODE_ATTEMPTS,
  RESEND_COOLDOWN_MS,
  canResend,
  checkCode,
  generateCode,
  hashCode,
  issueCode,
  verificationEmail,
} from "@/lib/emailVerification";

const NOW = new Date("2026-12-01T10:00:00Z");
const later = (ms: number) => new Date(NOW.getTime() + ms);

function pending(code: string, overrides = {}) {
  return { hash: hashCode(code), expiry: later(CODE_TTL_MS), attempts: 0, ...overrides };
}

describe("generateCode", () => {
  // The page and the email both promise six digits, leading zeros included.
  it("is_always_six_digits", () => {
    for (let i = 0; i < 200; i++) {
      expect(generateCode()).toMatch(/^\d{6}$/);
    }
  });
});

describe("hashCode", () => {
  it("does_not_store_the_code_itself", () => {
    expect(hashCode("123456")).not.toContain("123456");
  });
});

describe("checkCode", () => {
  it("accepts_the_right_code", () => {
    expect(checkCode(pending("123456"), "123456", NOW)).toBe("ok");
  });

  // Codes are pasted from emails, often with a stray space.
  it("ignores_spaces_around_the_typed_code", () => {
    expect(checkCode(pending("123456"), " 123456 ", NOW)).toBe("ok");
  });

  it("rejects_a_wrong_code", () => {
    expect(checkCode(pending("123456"), "654321", NOW)).toBe("wrong");
  });

  it("rejects_the_right_code_once_it_has_timed_out", () => {
    expect(checkCode(pending("123456"), "123456", later(CODE_TTL_MS))).toBe("expired");
  });

  it("treats_an_account_without_a_code_as_expired", () => {
    expect(checkCode({}, "123456", NOW)).toBe("expired");
  });

  // Otherwise a script could walk through all million codes.
  it("locks_even_the_right_code_after_too_many_wrong_tries", () => {
    expect(checkCode(pending("123456", { attempts: MAX_CODE_ATTEMPTS }), "123456", NOW)).toBe("locked");
  });

  it("still_accepts_the_right_code_on_the_last_allowed_try", () => {
    expect(checkCode(pending("123456", { attempts: MAX_CODE_ATTEMPTS - 1 }), "123456", NOW)).toBe("ok");
  });
});

describe("canResend", () => {
  it("allows_the_first_email", () => {
    expect(canResend(undefined, NOW)).toBe(true);
  });

  it("refuses_a_second_email_inside_the_cooldown", () => {
    expect(canResend(NOW, later(RESEND_COOLDOWN_MS - 1))).toBe(false);
  });

  it("allows_another_email_once_the_cooldown_is_over", () => {
    expect(canResend(NOW, later(RESEND_COOLDOWN_MS))).toBe(true);
  });
});

describe("issueCode", () => {
  it("stores_a_hash_that_matches_the_code_it_hands_out", () => {
    const { code, fields } = issueCode(NOW);

    expect(fields.verifyCodeHash).toBe(hashCode(code));
  });

  // A new code must not inherit the old one's used-up tries.
  it("starts_the_new_code_with_no_wrong_tries_and_a_full_lifetime", () => {
    const { fields } = issueCode(NOW);

    expect(fields.verifyAttempts).toBe(0);
    expect(fields.verifyCodeExpiry).toEqual(later(CODE_TTL_MS));
    expect(fields.verifyCodeSentAt).toEqual(NOW);
  });
});

describe("verificationEmail", () => {
  it("shows_the_code", () => {
    expect(verificationEmail("Ala", "004217").html).toContain("004217");
  });

  // The name is typed by the person signing up and lands inside HTML.
  it("escapes_the_name", () => {
    const { html } = verificationEmail("<script>x</script>", "123456");

    expect(html).not.toContain("<script>");
  });
});
