import { describe, expect, it } from "vitest";
import { canJoinSession } from "@/lib/sessionAccess";

const booking = { studentId: "student-1", teacherId: "teacher-1", status: "confirmed" };

describe("canJoinSession", () => {
  it("lets the booking's student and teacher in", () => {
    expect(canJoinSession(booking, { id: "student-1", role: "student" })).toBe(true);
    expect(canJoinSession(booking, { id: "teacher-1", role: "teacher" })).toBe(true);
  });

  it("keeps out a student or teacher of another booking", () => {
    expect(canJoinSession(booking, { id: "student-2", role: "student" })).toBe(false);
    expect(canJoinSession(booking, { id: "teacher-2", role: "teacher" })).toBe(false);
  });

  it("lets an admin into any teacher's room", () => {
    expect(canJoinSession(booking, { id: "admin-system", role: "admin" })).toBe(true);
  });

  it("lets nobody into a booking that is not confirmed, not even an admin", () => {
    // An unpaid or cancelled booking has no session to supervise, and its room
    // name may be shared with a paid class.
    for (const status of ["pending", "cancelled", "completed"]) {
      expect(canJoinSession({ ...booking, status }, { id: "student-1", role: "student" })).toBe(false);
      expect(canJoinSession({ ...booking, status }, { id: "admin-system", role: "admin" })).toBe(false);
    }
  });
});
