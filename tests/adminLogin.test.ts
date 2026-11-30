import { describe, expect, it } from "vitest";
import { isAdminLogin } from "@/lib/adminLogin";

const SECRET = "a-long-secret-phrase";

describe("isAdminLogin", () => {
  it("accepts_the_admin_login_with_the_configured_password", () => {
    expect(isAdminLogin("admin", SECRET, SECRET)).toBe(true);
  });

  it("rejects_a_wrong_password", () => {
    expect(isAdminLogin("admin", "a-long-secret-phrasf", SECRET)).toBe(false);
  });

  it("rejects_another_login_name_even_with_the_right_password", () => {
    expect(isAdminLogin("teacher@example.com", SECRET, SECRET)).toBe(false);
  });

  // A deploy that forgot the setting must not fall back to any default password.
  it("lets_nobody_in_while_no_password_is_configured", () => {
    expect(isAdminLogin("admin", "admin", undefined)).toBe(false);
    expect(isAdminLogin("admin", "", "")).toBe(false);
  });

  // "admin" as the configured password would recreate the old open door.
  it("ignores_a_configured_password_that_is_too_short", () => {
    expect(isAdminLogin("admin", "admin", "admin")).toBe(false);
  });
});
