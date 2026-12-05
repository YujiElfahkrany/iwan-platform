// One-off conversion of the old one-to-one lessons into one-session classes,
// so the platform only knows classes. A lesson keeps its teacher, time, price,
// student and room name; the room name is what recordings, captions, notes and
// the attendance log are keyed by, so all of those stay attached.
//
// Reads bookings, slots and attendance rows through the raw collections: the
// app's models no longer accept a "1on1" type, and the slot model is gone.
import mongoose from "mongoose";
import { Class } from "@/models/Class";
import { TeacherProfile } from "@/models/TeacherProfile";
import { User } from "@/models/User";
import { newInviteCode } from "@/lib/classInvite";

export interface OldLessonBooking {
  _id: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  teacherId: mongoose.Types.ObjectId;
  status: "pending" | "confirmed" | "completed" | "cancelled";
  meetingRoomName: string;
  slotId?: mongoose.Types.ObjectId;
}

export interface OldSlot {
  startTime: Date;
  endTime: Date;
  price: number;
}

export interface ConvertedClassFields {
  teacherId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  subject: string;
  startTime: Date;
  endTime: Date;
  price: number;
  maxStudents: 1;
  enrolledStudents: mongoose.Types.ObjectId[];
  meetingRoomName: string;
  status: "full" | "completed" | "cancelled";
  isPrivate: true;
  inviteCode: string;
  totalSessions: 1;
  daysOfWeek: [];
}

/**
 * The class that stands in for one old lesson. The title names the teacher
 * only: a full class is still listed publicly, and a student's name must not
 * appear there. A cancelled lesson has nobody enrolled, as a class someone
 * left would; a lesson whose time has passed is completed and so unlisted.
 * Every converted lesson is private: a one-to-one lesson was never for others to join.
 */
export function classFromOldLesson(input: {
  booking: OldLessonBooking;
  slot: OldSlot;
  teacherName: string;
  subject: string;
  now: Date;
}): ConvertedClassFields {
  const { booking, slot, teacherName, subject, now } = input;
  const cancelled = booking.status === "cancelled";
  const status = cancelled ? "cancelled" : slot.endTime.getTime() <= now.getTime() ? "completed" : "full";
  return {
    teacherId: booking.teacherId,
    title: `Lesson with ${teacherName}`,
    description: "",
    subject,
    startTime: slot.startTime,
    endTime: slot.endTime,
    price: slot.price,
    maxStudents: 1,
    enrolledStudents: cancelled ? [] : [booking.studentId],
    meetingRoomName: booking.meetingRoomName,
    status,
    isPrivate: true,
    inviteCode: newInviteCode(),
    totalSessions: 1,
    daysOfWeek: [],
  };
}

export interface ConversionReport {
  converted: string[];
  /** Lessons left as they were, with why; they need a decision by hand. */
  skipped: { bookingId: string; reason: string }[];
}

/**
 * Converts every booking still typed "1on1". Safe to run again: a converted
 * booking is typed "class" and is not picked up a second time.
 */
export async function convertOldLessons(now: Date = new Date()): Promise<ConversionReport> {
  const db = mongoose.connection.db;
  if (!db) throw new Error("Not connected to MongoDB");
  const bookings = db.collection<OldLessonBooking & { type: string }>("bookings");
  const slots = db.collection<OldSlot & { _id: mongoose.Types.ObjectId }>("slots");
  const presence = db.collection("sessionpresences");
  const transcripts = db.collection("sessiontranscripts");

  const report: ConversionReport = { converted: [], skipped: [] };
  const old = await bookings.find({ type: "1on1" }).toArray();

  for (const booking of old) {
    const bookingId = booking._id.toString();
    const slot = booking.slotId ? await slots.findOne({ _id: booking.slotId }) : null;
    if (!slot) {
      report.skipped.push({ bookingId, reason: "its slot no longer exists, so its time is unknown" });
      continue;
    }
    const [teacher, profile] = await Promise.all([
      User.findById(booking.teacherId, { name: 1 }).lean<{ name: string }>(),
      TeacherProfile.findOne({ userId: booking.teacherId }, { subjects: 1 }).lean<{ subjects: string[] }>(),
    ]);
    if (!teacher) {
      report.skipped.push({ bookingId, reason: "its teacher account no longer exists" });
      continue;
    }
    const subject = profile?.subjects?.[0];
    if (!subject) {
      report.skipped.push({ bookingId, reason: "its teacher has no subject to file the class under" });
      continue;
    }

    // A run cut short after creating the class but before retyping the booking
    // finds the class again by its room name instead of making a second one.
    const cls =
      (await Class.findOne({ meetingRoomName: booking.meetingRoomName }, { _id: 1 })) ??
      (await Class.create(classFromOldLesson({ booking, slot, teacherName: teacher.name, subject, now })));
    await bookings.updateOne(
      { _id: booking._id },
      { $set: { type: "class", classId: cls._id }, $unset: { slotId: "" } }
    );
    await presence.updateMany(
      { bookingId: booking._id, type: "1on1" },
      { $set: { type: "class", classId: cls._id } }
    );
    // Notes are found through their class, and a lesson's transcripts had none.
    await transcripts.updateMany(
      { channel: booking.meetingRoomName, classId: { $exists: false } },
      { $set: { classId: cls._id } }
    );
    report.converted.push(bookingId);
  }
  return report;
}
