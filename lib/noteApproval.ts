// The teacher's review of a lesson's notes: they fix the text in their own
// language, approve, and the notes go to the students in every language.
// Model calls and email are injected, so this is testable against fakes.
import mongoose from "mongoose";
import { SessionTranscript } from "@/models/SessionTranscript";
import { Class } from "@/models/Class";
import { Booking } from "@/models/Booking";
import { User } from "@/models/User";
import type { PlatformLocale } from "@/lib/captions";
import type { NotesSource } from "@/lib/notesLink";
import {
  MAX_APPROVED_NOTE_CHARS,
  approvedNote,
  buildNoteTranslationPrompt,
  type SessionNote,
} from "@/lib/sessionNotes";

export interface ApprovedLesson {
  source: NotesSource;
  /** The class title; absent for a 1-on-1 lesson. */
  classTitle?: string;
  dateKey: string;
  note: SessionNote;
  students: { name: string; email: string }[];
}

export interface NoteApprovalDeps {
  translate(prompt: string): Promise<unknown>;
  /** Sends the approved notes to the lesson's students. */
  announce(lesson: ApprovedLesson): Promise<void>;
}

export type ApprovalResult =
  /** `emailed` is false when the notes were approved but the email failed. */
  | { ok: true; emailed: boolean }
  | { ok: false; error: "not_found" | "forbidden" | "not_awaiting" | "invalid_text" | "translation_failed" };

/** The teacher and students of the lesson a transcript belongs to. */
async function lessonParties(rec: { channel: string; classId?: unknown }) {
  if (rec.classId) {
    const cls = await Class.findById(rec.classId)
      .select("teacherId enrolledStudents title")
      .lean<{ teacherId: unknown; enrolledStudents: unknown[]; title: string } | null>();
    if (!cls) return null;
    return {
      teacherId: String(cls.teacherId),
      studentIds: cls.enrolledStudents.map(String),
      classTitle: cls.title as string | undefined,
      source: { classId: String(rec.classId) } as NotesSource,
    };
  }
  // A 1-on-1 lesson's room belongs to exactly one booking.
  const booking = await Booking.findOne({ meetingRoomName: rec.channel, type: "1on1" })
    .select("_id teacherId studentId")
    .lean<{ _id: unknown; teacherId: unknown; studentId: unknown } | null>();
  if (!booking) return null;
  return {
    teacherId: String(booking.teacherId),
    studentIds: [String(booking.studentId)],
    classTitle: undefined,
    source: { bookingId: String(booking._id) } as NotesSource,
  };
}

/**
 * Approves one lesson's notes as the teacher wrote them in `locale`, then
 * announces them to the students. Notes are approved once: a second approval
 * (a double click, a second tab) is refused instead of emailing twice.
 */
export async function approveNotes(
  input: { noteId: string; teacherId: string; text: string; locale: PlatformLocale },
  deps: NoteApprovalDeps,
  now: Date,
): Promise<ApprovalResult> {
  if (!mongoose.Types.ObjectId.isValid(input.noteId)) return { ok: false, error: "not_found" };
  const rec = await SessionTranscript.findById(input.noteId)
    .select("channel classId dateKey noteStatus reviewStatus")
    .lean<{ channel: string; classId?: unknown; dateKey: string; noteStatus: string; reviewStatus?: string } | null>();
  if (!rec) return { ok: false, error: "not_found" };

  const parties = await lessonParties(rec);
  if (!parties) return { ok: false, error: "not_found" };
  if (parties.teacherId !== input.teacherId) return { ok: false, error: "forbidden" };
  if (rec.noteStatus !== "done" || rec.reviewStatus !== "awaiting") return { ok: false, error: "not_awaiting" };

  const text = input.text.trim();
  if (!text || text.length > MAX_APPROVED_NOTE_CHARS) return { ok: false, error: "invalid_text" };

  const note = approvedNote(await deps.translate(buildNoteTranslationPrompt(text, input.locale)), text, input.locale);
  if (!note) return { ok: false, error: "translation_failed" };

  // Only the first approval wins; it alone goes on to email the students.
  const { modifiedCount } = await SessionTranscript.updateOne(
    { _id: input.noteId, reviewStatus: "awaiting" },
    { $set: { note, reviewStatus: "approved", approvedAt: now, approvedBy: input.teacherId } },
  );
  if (modifiedCount !== 1) return { ok: false, error: "not_awaiting" };

  const students = await User.find({ _id: { $in: parties.studentIds } })
    .select("name email")
    .lean<{ name: string; email: string }[]>();
  // The approval stands even if mail is down: students can read the notes on
  // their dashboard, and the teacher is told the email did not go out.
  try {
    await deps.announce({ source: parties.source, classTitle: parties.classTitle, dateKey: rec.dateKey, note, students });
    return { ok: true, emailed: true };
  } catch (err) {
    console.error(`approved notes email failed for ${input.noteId}`, err);
    return { ok: true, emailed: false };
  }
}
