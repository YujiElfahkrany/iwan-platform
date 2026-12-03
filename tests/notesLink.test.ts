// Links in the notes email must land on the card that opens itself; a
// mismatch here sends people to a page where nothing happens.
import { describe, expect, it } from "vitest";
import { notesAnchor, notesPagePath } from "@/lib/notesLink";

describe("notesPagePath", () => {
  it("sends a class's notes to the classes page of the reader's role", () => {
    expect(notesPagePath("student", { classId: "c1" })).toBe("/dashboard/student/classes#notes-class-c1");
    expect(notesPagePath("teacher", { classId: "c1" })).toBe("/dashboard/teacher/classes#notes-class-c1");
  });

  // 1-on-1 lessons have no class card; their notes sit on the booking.
  it("sends a 1-on-1 lesson's notes to the bookings page", () => {
    expect(notesPagePath("student", { bookingId: "b1" })).toBe("/dashboard/student/bookings#notes-booking-b1");
  });

  it("links to the same anchor the card carries", () => {
    expect(notesPagePath("teacher", { bookingId: "b1" }).split("#")[1]).toBe(notesAnchor({ bookingId: "b1" }));
  });
});
