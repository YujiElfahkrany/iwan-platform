import { describe, expect, it } from "vitest";
import { canSeeTeacherPrices, isOtherTeacher } from "@/lib/pricing";

const teacher = { id: "t1", role: "teacher" };

describe("isOtherTeacher", () => {
  it("is true for a teacher looking at a colleague", () => {
    expect(isOtherTeacher(teacher, "t2")).toBe(true);
  });

  it("is false for a teacher looking at themselves", () => {
    expect(isOtherTeacher(teacher, "t1")).toBe(false);
  });

  it("is false for students, admins and signed-out visitors", () => {
    expect(isOtherTeacher({ id: "s1", role: "student" }, "t1")).toBe(false);
    expect(isOtherTeacher({ id: "admin-system", role: "admin" }, "t1")).toBe(false);
    expect(isOtherTeacher(null, "t1")).toBe(false);
    expect(isOtherTeacher(undefined, "t1")).toBe(false);
  });
});

describe("canSeeTeacherPrices", () => {
  it("shows a teacher their own prices but not a colleague's", () => {
    expect(canSeeTeacherPrices(teacher, "t1")).toBe(true);
    expect(canSeeTeacherPrices(teacher, "t2")).toBe(false);
  });

  it("shows students and admins every teacher's prices", () => {
    expect(canSeeTeacherPrices({ id: "s1", role: "student" }, "t1")).toBe(true);
    expect(canSeeTeacherPrices({ id: "admin-system", role: "admin" }, "t1")).toBe(true);
  });

  it("shows signed-out visitors no prices", () => {
    expect(canSeeTeacherPrices(null, "t1")).toBe(false);
    expect(canSeeTeacherPrices(undefined, "t1")).toBe(false);
  });
});
