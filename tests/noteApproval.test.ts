// The teacher's approval of a lesson's notes (lib/noteApproval.ts). A mistake
// here lets someone else release notes, emails students twice, or loses the
// teacher's own wording in their language.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SessionTranscript } from "@/models/SessionTranscript";
import { Class } from "@/models/Class";
import { Booking } from "@/models/Booking";
import { User } from "@/models/User";
import { approveNotes, type ApprovedLesson } from "@/lib/noteApproval";

let mongod: MongoMemoryServer;
const now = new Date("2026-12-03T09:00:00Z");
const DRAFT = { en: "Draft.", ar: "مسودة.", ru: "Черновик." };
const TRANSLATED = JSON.stringify({ en: "Verbs. Homework p. 5.", ar: "الأفعال. الواجب ص ٥.", ru: "Глаголы. Задание с. 5." });

async function makeUser(name: string, role: string) {
  const u = await User.create({ name, email: `${name.toLowerCase()}@example.com`, passwordHash: "x", role, status: "approved" });
  return u._id;
}

/** A class with one enrolled student and notes awaiting the teacher. */
async function classWithNotes() {
  const teacher = await makeUser("Sara", "teacher");
  const student = await makeUser("Amal", "student");
  const cls = await Class.create({
    teacherId: teacher, title: "Nahw", subject: "Arabic", startTime: now, endTime: now,
    price: 100, maxStudents: 5, meetingRoomName: "room-c", enrolledStudents: [student],
  });
  const rec = await SessionTranscript.create({
    channel: "room-c", classId: cls._id, dateKey: "2026-12-02", lines: [], lastLineAt: now,
    noteStatus: "done", note: DRAFT, noteAttempts: 1, reviewStatus: "awaiting",
  });
  return { teacher: String(teacher), cls, rec };
}

function fakes(reply: unknown = TRANSLATED, announceFails = false) {
  const announced: ApprovedLesson[] = [];
  return {
    announced,
    deps: {
      translate: async () => reply,
      announce: async (lesson: ApprovedLesson) => {
        if (announceFails) throw new Error("smtp down");
        announced.push(lesson);
      },
    },
  };
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([SessionTranscript.deleteMany({}), Class.deleteMany({}), Booking.deleteMany({}), User.deleteMany({})]);
});

describe("approveNotes", () => {
  it("releases the notes, keeping the teacher's words in their language", async () => {
    const { teacher, rec } = await classWithNotes();
    const { deps } = fakes();

    const result = await approveNotes({ noteId: String(rec._id), teacherId: teacher, text: "  نحو: الأفعال.  ", locale: "ar" }, deps, now);

    expect(result).toEqual({ ok: true, emailed: true });
    const saved = await SessionTranscript.findById(rec._id).lean();
    expect(saved?.reviewStatus).toBe("approved");
    expect(saved?.note).toEqual({ ar: "نحو: الأفعال.", en: "Verbs. Homework p. 5.", ru: "Глаголы. Задание с. 5." });
    expect(saved?.approvedAt).toEqual(now);
  });

  it("emails the class's students with the approved notes", async () => {
    const { teacher, rec, cls } = await classWithNotes();
    const { deps, announced } = fakes();

    await approveNotes({ noteId: String(rec._id), teacherId: teacher, text: "Verbs.", locale: "en" }, deps, now);

    expect(announced).toHaveLength(1);
    expect(announced[0]).toMatchObject({ source: { classId: String(cls._id) }, classTitle: "Nahw", dateKey: "2026-12-02" });
    expect(announced[0].students.map((s) => s.email)).toEqual(["amal@example.com"]);
  });

  it("refuses anyone but the lesson's teacher", async () => {
    const { rec } = await classWithNotes();
    const other = String(await makeUser("Omar", "teacher"));

    const result = await approveNotes({ noteId: String(rec._id), teacherId: other, text: "x", locale: "en" }, fakes().deps, now);

    expect(result).toEqual({ ok: false, error: "forbidden" });
  });

  // A double click or a second tab must not email the students twice.
  it("approves only once", async () => {
    const { teacher, rec } = await classWithNotes();
    const { deps, announced } = fakes();
    const input = { noteId: String(rec._id), teacherId: teacher, text: "Verbs.", locale: "en" as const };

    await approveNotes(input, deps, now);
    const second = await approveNotes(input, deps, now);

    expect(second).toEqual({ ok: false, error: "not_awaiting" });
    expect(announced).toHaveLength(1);
  });

  it("refuses empty text", async () => {
    const { teacher, rec } = await classWithNotes();
    const result = await approveNotes({ noteId: String(rec._id), teacherId: teacher, text: "   ", locale: "en" }, fakes().deps, now);
    expect(result).toEqual({ ok: false, error: "invalid_text" });
  });

  // Nothing is released half-translated: the teacher can try again.
  it("leaves the notes awaiting when the translation is unusable", async () => {
    const { teacher, rec } = await classWithNotes();

    const result = await approveNotes({ noteId: String(rec._id), teacherId: teacher, text: "Verbs.", locale: "en" }, fakes("nonsense").deps, now);

    expect(result).toEqual({ ok: false, error: "translation_failed" });
    expect((await SessionTranscript.findById(rec._id).lean())?.reviewStatus).toBe("awaiting");
  });

  it("keeps the approval when the email fails, and says so", async () => {
    const { teacher, rec } = await classWithNotes();

    const result = await approveNotes({ noteId: String(rec._id), teacherId: teacher, text: "Verbs.", locale: "en" }, fakes(TRANSLATED, true).deps, now);

    expect(result).toEqual({ ok: true, emailed: false });
    expect((await SessionTranscript.findById(rec._id).lean())?.reviewStatus).toBe("approved");
  });

  it("sends a 1-on-1 lesson's notes to its one student", async () => {
    const teacher = await makeUser("Sara", "teacher");
    const student = await makeUser("Amal", "student");
    const booking = await Booking.create({
      studentId: student, teacherId: teacher, type: "1on1", status: "confirmed", meetingRoomName: "room-1",
    });
    const rec = await SessionTranscript.create({
      channel: "room-1", dateKey: "2026-12-02", lines: [], lastLineAt: now,
      noteStatus: "done", note: DRAFT, noteAttempts: 1, reviewStatus: "awaiting",
    });
    const { deps, announced } = fakes();

    await approveNotes({ noteId: String(rec._id), teacherId: String(teacher), text: "Verbs.", locale: "en" }, deps, now);

    expect(announced[0].source).toEqual({ bookingId: String(booking._id) });
    expect(announced[0].students.map((s) => s.email)).toEqual(["amal@example.com"]);
  });
});
