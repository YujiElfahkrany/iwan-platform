// Private classes (lib/classInvite.ts). A mistake here lists a private lesson
// to everyone, or locks its own student or teacher out of it.
import { describe, expect, it } from "vitest";
import { canSeeClass, inviteMatches, listedClassCondition, newInviteCode } from "@/lib/classInvite";

const priv = { isPrivate: true, inviteCode: "secret-code", teacherId: "t1", enrolledStudents: ["s1"] };

describe("newInviteCode", () => {
  // Guessing one must be hopeless: 16 random bytes.
  it("makes_a_long_url_safe_code_each_time", () => {
    const a = newInviteCode();
    expect(a).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(newInviteCode()).not.toBe(a);
  });
});

describe("inviteMatches", () => {
  it("matches_only_the_exact_code", () => {
    expect(inviteMatches(priv, "secret-code")).toBe(true);
    expect(inviteMatches(priv, "secret-codf")).toBe(false);
    expect(inviteMatches(priv, "secret")).toBe(false);
  });

  // A public class without a code must not open for an empty invite.
  it("never_matches_when_either_side_is_missing", () => {
    expect(inviteMatches({ inviteCode: undefined }, "")).toBe(false);
    expect(inviteMatches(priv, null)).toBe(false);
  });
});

describe("canSeeClass", () => {
  it("shows_a_public_class_to_anyone", () => {
    expect(canSeeClass({ ...priv, isPrivate: false }, null, null)).toBe(true);
  });

  it("shows_a_private_class_to_its_teacher_its_students_and_the_admin", () => {
    expect(canSeeClass(priv, { id: "t1", role: "teacher" }, null)).toBe(true);
    expect(canSeeClass(priv, { id: "s1", role: "student" }, null)).toBe(true);
    expect(canSeeClass(priv, { id: "a1", role: "admin" }, null)).toBe(true);
  });

  it("shows_a_private_class_to_whoever_holds_the_invite_code", () => {
    expect(canSeeClass(priv, null, "secret-code")).toBe(true);
    expect(canSeeClass(priv, { id: "s2", role: "student" }, "secret-code")).toBe(true);
  });

  it("hides_a_private_class_from_everyone_else", () => {
    expect(canSeeClass(priv, { id: "s2", role: "student" }, null)).toBe(false);
    expect(canSeeClass(priv, { id: "t2", role: "teacher" }, "wrong")).toBe(false);
    expect(canSeeClass(priv, null, null)).toBe(false);
  });
});

describe("listedClassCondition", () => {
  it("lists_public_classes_only_for_a_viewer_with_nothing_else", () => {
    expect(listedClassCondition(null, null)).toEqual({ $or: [{ isPrivate: { $ne: true } }] });
  });

  // A student must keep seeing (and reading the notes of) the private class they are in.
  it("adds_the_viewers_own_classes_and_the_invited_one", () => {
    expect(listedClassCondition("s1", "code")).toEqual({
      $or: [{ isPrivate: { $ne: true } }, { enrolledStudents: "s1" }, { inviteCode: "code" }],
    });
  });
});
