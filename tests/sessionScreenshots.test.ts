import { describe, expect, it } from "vitest";
import {
  buildScreenshotKey,
  canReadClassNotes,
  mergeSessionDays,
} from "@/lib/sessionScreenshots";
import { MAX_NOTED_SESSIONS } from "@/lib/sessionNotes";

const id = (value: string) => ({ toString: () => value });

describe("buildScreenshotKey", () => {
  // Recordings are wiped after a week by a storage rule on their folder;
  // screenshots must live outside it or the notes would lose their pictures.
  it("stores_pictures_outside_the_recordings_folder", () => {
    const key = buildScreenshotKey("class1", "2026-11-30", "shot1");

    expect(key).toBe("screenshots/class1/2026-11-30/shot1.jpg");
  });
});

describe("canReadClassNotes", () => {
  const cls = { teacherId: id("teacher"), enrolledStudents: [id("ala"), id("omar")] };

  it("lets_the_class_teacher_read", () => {
    expect(canReadClassNotes(cls, "teacher")).toBe(true);
  });

  it("lets_an_enrolled_student_read", () => {
    expect(canReadClassNotes(cls, "omar")).toBe(true);
  });

  it("refuses_someone_outside_the_class", () => {
    expect(canReadClassNotes(cls, "stranger")).toBe(false);
  });
});

describe("mergeSessionDays", () => {
  it("puts_a_days_pictures_with_that_days_note", () => {
    const days = mergeSessionDays(
      [{ dateKey: "2026-11-30", status: "done", note: "Covered noon rules" }],
      [{ id: "s1", dateKey: "2026-11-30", takenByName: "Ala" }],
      [],
    );

    expect(days).toEqual([
      {
        dateKey: "2026-11-30",
        status: "done",
        note: "Covered noon rules",
        screenshots: [{ id: "s1", takenByName: "Ala" }],
        attendees: [],
      },
    ]);
  });

  // Captions may be off for a whole session; its pictures must still show.
  it("shows_a_day_that_has_pictures_but_no_note", () => {
    const days = mergeSessionDays([], [{ id: "s1", dateKey: "2026-11-30", takenByName: "Ala" }], []);

    expect(days).toEqual([
      { dateKey: "2026-11-30", status: null, note: null, screenshots: [{ id: "s1", takenByName: "Ala" }], attendees: [] },
    ]);
  });

  it("lists_days_newest_first", () => {
    const days = mergeSessionDays(
      [{ dateKey: "2026-11-01", status: "pending", note: null }],
      [
        { id: "s1", dateKey: "2026-11-30", takenByName: "Ala" },
        { id: "s2", dateKey: "2026-10-15", takenByName: "Ala" },
      ],
      [],
    );

    expect(days.map((d) => d.dateKey)).toEqual(["2026-11-30", "2026-11-01", "2026-10-15"]);
  });

  it("keeps_a_days_pictures_in_the_order_given", () => {
    const days = mergeSessionDays(
      [],
      [
        { id: "first", dateKey: "2026-11-30", takenByName: "Ala" },
        { id: "second", dateKey: "2026-11-30", takenByName: "Omar" },
      ],
      [],
    );

    expect(days[0].screenshots.map((s) => s.id)).toEqual(["first", "second"]);
  });

  // The response is bounded the same way the notes alone were.
  it("keeps_only_the_newest_days_past_the_limit", () => {
    const shots = Array.from({ length: MAX_NOTED_SESSIONS + 5 }, (_, i) => ({
      id: `s${i}`,
      dateKey: `2026-01-${String(i + 1).padStart(2, "0")}`,
      takenByName: "Ala",
    }));

    const days = mergeSessionDays([], shots, []);

    expect(days).toHaveLength(MAX_NOTED_SESSIONS);
    expect(days[0].dateKey).toBe(shots[shots.length - 1].dateKey);
  });

  // Attendance alone makes a day: a class with no captions and no pictures
  // still happened, and the teacher wants to see who came.
  it("shows_a_day_that_has_only_attendance", () => {
    const days = mergeSessionDays([], [], [{ dateKey: "2026-12-03", name: "Omar" }]);

    expect(days).toEqual([
      { dateKey: "2026-12-03", status: null, note: null, screenshots: [], attendees: ["Omar"] },
    ]);
  });

  it("lists_a_days_attendees_alphabetically_with_that_days_note", () => {
    const days = mergeSessionDays(
      [{ dateKey: "2026-12-03", status: "done", note: "Covered madd" }],
      [],
      [
        { dateKey: "2026-12-03", name: "Omar" },
        { dateKey: "2026-12-03", name: "Amal" },
        { dateKey: "2026-12-01", name: "Zaid" },
      ],
    );

    expect(days[0]).toMatchObject({ note: "Covered madd", attendees: ["Amal", "Omar"] });
    expect(days[1].attendees).toEqual(["Zaid"]);
  });
});
