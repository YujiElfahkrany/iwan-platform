import { describe, expect, it } from "vitest";
import { isClassroomPath, supportWhatsAppUrl } from "@/lib/support";

describe("isClassroomPath", () => {
  it("is true for the live room of a booking", () => {
    expect(isClassroomPath("/session/665f1c2e9b1d4a0012345678")).toBe(true);
    expect(isClassroomPath("/session/665f1c2e9b1d4a0012345678/")).toBe(true);
  });

  it("is false for the recordings list under a session", () => {
    // That page has no call controls, so the help button stays.
    expect(isClassroomPath("/session/665f1c2e9b1d4a0012345678/recordings")).toBe(false);
  });

  it("is false everywhere else", () => {
    expect(isClassroomPath("/")).toBe(false);
    expect(isClassroomPath("/dashboard/teacher")).toBe(false);
    expect(isClassroomPath("/session")).toBe(false);
  });
});

describe("supportWhatsAppUrl", () => {
  it("routes female users to the female support number", () => {
    expect(supportWhatsAppUrl("female")).toBe("https://wa.me/201555277198");
  });

  it("routes male users to the default support number", () => {
    expect(supportWhatsAppUrl("male")).toBe("https://wa.me/819082272250");
  });

  it("falls back to the default number when gender is unknown", () => {
    expect(supportWhatsAppUrl(undefined)).toBe("https://wa.me/819082272250");
    expect(supportWhatsAppUrl("")).toBe("https://wa.me/819082272250");
  });
});
