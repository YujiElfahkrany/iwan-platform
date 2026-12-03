// Pictures of the teacher's shared screen, kept with a class's session notes.
// Rules only; reading the picture and storing it happen in the API routes.
import { MAX_NOTED_SESSIONS, type NoteStatus } from "@/lib/sessionNotes";

/** Largest upload accepted. A 1080p JPEG is a few hundred KB; this leaves room
 *  for a busy slide while staying under the host's request size limit. */
export const MAX_SCREENSHOT_BYTES = 3 * 1024 * 1024;
/** Guards the decoder against a tiny file that unpacks into a huge picture. */
export const MAX_SCREENSHOT_PIXELS = 20_000_000;
/** Stored pictures are scaled down to fit this box; a screen share is 720p. */
export const SCREENSHOT_MAX_WIDTH = 1920;
export const SCREENSHOT_MAX_HEIGHT = 1080;
export const SCREENSHOT_CONTENT_TYPE = "image/jpeg";
/** Per class and day, so one keen finger cannot bury the notes or the storage. */
export const MAX_SCREENSHOTS_PER_SESSION = 40;

/** Where one picture lives in storage. Outside `recordings/`, whose files are
 *  deleted after a week: these stay as long as the notes do. */
export function buildScreenshotKey(classId: string, dateKey: string, screenshotId: string): string {
  return `screenshots/${classId}/${dateKey}/${screenshotId}.jpg`;
}

interface ClassParties {
  teacherId: { toString(): string };
  enrolledStudents: readonly { toString(): string }[];
}

/** A class's notes and pictures are for its teacher and its enrolled students. */
export function canReadClassNotes(cls: ClassParties, userId: string): boolean {
  return (
    cls.teacherId.toString() === userId ||
    cls.enrolledStudents.some((studentId) => studentId.toString() === userId)
  );
}

export interface NoteOfDay {
  dateKey: string;
  status: NoteStatus;
  note: string | null;
  /** Only for the teacher, who reviews the notes: which notes to approve. */
  noteId?: string;
  /** Only for the teacher: the notes are not yet released to students. */
  awaitingReview?: boolean;
}

export interface ScreenshotOfDay {
  id: string;
  dateKey: string;
  takenByName: string;
}

export interface AttendeeOfDay {
  dateKey: string;
  name: string;
}

export interface SessionDay {
  dateKey: string;
  /** null when the day has pictures but nobody had captions on. */
  status: NoteStatus | null;
  note: string | null;
  screenshots: { id: string; takenByName: string }[];
  /** Names of the students who came, alphabetical. */
  attendees: string[];
  noteId?: string;
  awaitingReview?: boolean;
}

/**
 * One entry per session day, newest first, holding that day's written note,
 * its pictures and who came. A day shows up when it has any of them, since a
 * class can run without captions or pictures.
 */
export function mergeSessionDays(
  notes: readonly NoteOfDay[],
  screenshots: readonly ScreenshotOfDay[],
  attendance: readonly AttendeeOfDay[],
): SessionDay[] {
  const days = new Map<string, SessionDay>();
  const dayFor = (dateKey: string): SessionDay => {
    let day = days.get(dateKey);
    if (!day) {
      day = { dateKey, status: null, note: null, screenshots: [], attendees: [] };
      days.set(dateKey, day);
    }
    return day;
  };
  for (const { dateKey, ...note } of notes) Object.assign(dayFor(dateKey), note);
  for (const shot of screenshots) {
    dayFor(shot.dateKey).screenshots.push({ id: shot.id, takenByName: shot.takenByName });
  }
  for (const person of attendance) dayFor(person.dateKey).attendees.push(person.name);
  for (const day of days.values()) day.attendees.sort((a, b) => a.localeCompare(b));
  // dateKey is YYYY-MM-DD, so comparing the text compares the dates.
  return [...days.values()]
    .sort((a, b) => (a.dateKey < b.dateKey ? 1 : a.dateKey > b.dateKey ? -1 : 0))
    .slice(0, MAX_NOTED_SESSIONS);
}
