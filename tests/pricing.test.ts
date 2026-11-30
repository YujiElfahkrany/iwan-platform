import { describe, expect, it } from "vitest";
import { canSeeTeacherPrices, isOtherTeacher, studentClassPrice, teacherClassEarnings } from "@/lib/pricing";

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

describe("studentClassPrice", () => {
  // The number a teacher types is the number a student is charged: nothing is
  // added on top, so no page can show one price and bill another.
  it("charges_the_student_exactly_the_class_price", () => {
    expect(studentClassPrice(250)).toBe(250);
  });

  it("keeps_a_free_class_free", () => {
    expect(studentClassPrice(0)).toBe(0);
  });
});

describe("teacherClassEarnings", () => {
  it("takes_the_platform_fee_out_of_the_class_price", () => {
    expect(teacherClassEarnings(250)).toBe(200);
  });

  it("rounds_to_whole_piastres", () => {
    expect(teacherClassEarnings(33.33)).toBe(26.66);
  });
});
