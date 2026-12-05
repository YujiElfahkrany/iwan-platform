// The one-off conversion of old one-to-one lessons into one-session classes
// (lib/oneOnOneConversion.ts). A mistake here loses a paid lesson from both
// dashboards, detaches its recordings and notes, or puts a student's name on
// the public class list.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Class } from "@/models/Class";
import { TeacherProfile } from "@/models/TeacherProfile";
import { User } from "@/models/User";
import { classFromOldLesson, convertOldLessons, type OldLessonBooking } from "@/lib/oneOnOneConversion";

const NOW = new Date("2026-12-05T12:00:00Z");
const FUTURE = { startTime: new Date("2026-12-10T10:00:00Z"), endTime: new Date("2026-12-10T11:00:00Z"), price: 300 };
const PAST = { startTime: new Date("2026-11-01T10:00:00Z"), endTime: new Date("2026-11-01T11:00:00Z"), price: 300 };

let mongod: MongoMemoryServer;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await mongoose.connection.db!.dropDatabase();
});

function oldBooking(overrides: Partial<OldLessonBooking> = {}): OldLessonBooking {
  return {
    _id: new mongoose.Types.ObjectId(),
    studentId: new mongoose.Types.ObjectId(),
    teacherId: new mongoose.Types.ObjectId(),
    status: "confirmed",
    meetingRoomName: "iwan-1on1-abc12345",
    ...overrides,
  };
}

describe("classFromOldLesson", () => {
  it("keeps_teacher_time_price_room_and_student", () => {
    const booking = oldBooking();
    const cls = classFromOldLesson({ booking, slot: FUTURE, teacherName: "Huda", subject: "fiqh", now: NOW });
    expect(cls).toMatchObject({
      teacherId: booking.teacherId,
      startTime: FUTURE.startTime,
      endTime: FUTURE.endTime,
      price: 300,
      meetingRoomName: "iwan-1on1-abc12345",
      enrolledStudents: [booking.studentId],
      maxStudents: 1,
      totalSessions: 1,
      daysOfWeek: [],
      subject: "fiqh",
    });
  });

  // Full classes stay on the public list, so the title must not carry the student.
  it("title_names_the_teacher_only", () => {
    const cls = classFromOldLesson({ booking: oldBooking(), slot: FUTURE, teacherName: "Huda", subject: "fiqh", now: NOW });
    expect(cls.title).toBe("Lesson with Huda");
  });

  // A one-to-one lesson was never for others to join.
  it("converted_class_is_private_with_an_invite_code", () => {
    const cls = classFromOldLesson({ booking: oldBooking(), slot: FUTURE, teacherName: "Huda", subject: "fiqh", now: NOW });
    expect(cls.isPrivate).toBe(true);
    expect(cls.inviteCode).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it("upcoming_lesson_becomes_a_full_class", () => {
    const cls = classFromOldLesson({ booking: oldBooking(), slot: FUTURE, teacherName: "Huda", subject: "fiqh", now: NOW });
    expect(cls.status).toBe("full");
  });

  it("past_lesson_becomes_a_completed_class", () => {
    const cls = classFromOldLesson({ booking: oldBooking(), slot: PAST, teacherName: "Huda", subject: "fiqh", now: NOW });
    expect(cls.status).toBe("completed");
  });

  // A cancelled lesson has nobody in it, like a class every student left.
  it("cancelled_lesson_becomes_a_cancelled_class_with_nobody_enrolled", () => {
    const booking = oldBooking({ status: "cancelled" });
    const cls = classFromOldLesson({ booking, slot: FUTURE, teacherName: "Huda", subject: "fiqh", now: NOW });
    expect(cls.status).toBe("cancelled");
    expect(cls.enrolledStudents).toEqual([]);
  });
});

describe("convertOldLessons", () => {
  async function seedLesson(opts: { subjects?: string[]; withSlot?: boolean } = {}) {
    const db = mongoose.connection.db!;
    const teacher = await User.create({ name: "Huda", email: `t-${Date.now()}-${Math.random()}@x.com`, passwordHash: "x", role: "teacher" });
    await TeacherProfile.create({ userId: teacher._id, subjects: opts.subjects ?? ["fiqh"] });
    const slotId = new mongoose.Types.ObjectId();
    if (opts.withSlot !== false) await db.collection("slots").insertOne({ _id: slotId, teacherId: teacher._id, ...FUTURE });
    const booking = oldBooking({ teacherId: teacher._id, slotId });
    await db.collection("bookings").insertOne({ ...booking, type: "1on1" });
    await db.collection("sessionpresences").insertOne({ bookingId: booking._id, type: "1on1", channel: booking.meetingRoomName });
    return booking;
  }

  it("retypes_the_booking_and_links_it_to_the_new_class", async () => {
    const booking = await seedLesson();
    const report = await convertOldLessons(NOW);
    const row = await mongoose.connection.db!.collection("bookings").findOne({ _id: booking._id });
    const cls = await Class.findOne({ meetingRoomName: booking.meetingRoomName });
    expect(report.converted).toEqual([booking._id.toString()]);
    expect(row).toMatchObject({ type: "class", classId: cls!._id });
    expect(row!.slotId).toBeUndefined();
  });

  // The class notes and the platform fee read attendance by class.
  it("files_the_lessons_attendance_under_the_new_class", async () => {
    const booking = await seedLesson();
    await convertOldLessons(NOW);
    const cls = await Class.findOne({ meetingRoomName: booking.meetingRoomName });
    const row = await mongoose.connection.db!.collection("sessionpresences").findOne({ bookingId: booking._id });
    expect(row).toMatchObject({ type: "class", classId: cls!._id });
  });

  it("files_the_lessons_notes_under_the_new_class", async () => {
    const booking = await seedLesson();
    const db = mongoose.connection.db!;
    await db.collection("sessiontranscripts").insertOne({ channel: booking.meetingRoomName, dateKey: "2026-11-01" });
    await convertOldLessons(NOW);
    const cls = await Class.findOne({ meetingRoomName: booking.meetingRoomName });
    const row = await db.collection("sessiontranscripts").findOne({ channel: booking.meetingRoomName });
    expect(row!.classId).toEqual(cls!._id);
  });

  it("running_twice_makes_one_class", async () => {
    await seedLesson();
    await convertOldLessons(NOW);
    const second = await convertOldLessons(NOW);
    expect(second.converted).toEqual([]);
    expect(await Class.countDocuments()).toBe(1);
  });

  // A run cut short after the class was made must not make a second one.
  it("reuses_a_class_already_made_for_the_room", async () => {
    const booking = await seedLesson();
    const existing = await Class.create(
      classFromOldLesson({ booking, slot: FUTURE, teacherName: "Huda", subject: "fiqh", now: NOW })
    );
    await convertOldLessons(NOW);
    const row = await mongoose.connection.db!.collection("bookings").findOne({ _id: booking._id });
    expect(await Class.countDocuments()).toBe(1);
    expect(row!.classId).toEqual(existing._id);
  });

  // Without a time or a subject there is no valid class; the operator decides.
  it("skips_a_lesson_whose_slot_is_gone", async () => {
    const booking = await seedLesson({ withSlot: false });
    const report = await convertOldLessons(NOW);
    expect(report.skipped).toEqual([{ bookingId: booking._id.toString(), reason: expect.stringContaining("slot") }]);
    expect(await Class.countDocuments()).toBe(0);
  });

  it("skips_a_lesson_whose_teacher_has_no_subject", async () => {
    const booking = await seedLesson({ subjects: [] });
    const report = await convertOldLessons(NOW);
    expect(report.skipped).toEqual([{ bookingId: booking._id.toString(), reason: expect.stringContaining("subject") }]);
  });
});
