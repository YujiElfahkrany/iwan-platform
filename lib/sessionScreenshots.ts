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
}

export interface ScreenshotOfDay {
  id: string;
  dateKey: string;
  takenByName: string;
}

export interface SessionDay {
  dateKey: string;
  /** null when the day has pictures but nobody had captions on. */
  status: NoteStatus | null;
  note: string | null;
  screenshots: { id: string; takenByName: string }[];
}

/**
 * One entry per session day, newest first, holding that day's written note and
 * its pictures. A day shows up when it has either, since a class can take
 * pictures without captions and the other way round.
 */
export function mergeSessionDays(
  notes: readonly NoteOfDay[],
  screenshots: readonly ScreenshotOfDay[],
): SessionDay[] {
  const days = new Map<string, SessionDay>();
  for (const n of notes) {
    days.set(n.dateKey, { dateKey: n.dateKey, status: n.status, note: n.note, screenshots: [] });
  }
  for (const shot of screenshots) {
    let day = days.get(shot.dateKey);
    if (!day) {
      day = { dateKey: shot.dateKey, status: null, note: null, screenshots: [] };
      days.set(shot.dateKey, day);
    }
    day.screenshots.push({ id: shot.id, takenByName: shot.takenByName });
  }
  // dateKey is YYYY-MM-DD, so comparing the text compares the dates.
  return [...days.values()]
    .sort((a, b) => (a.dateKey < b.dateKey ? 1 : a.dateKey > b.dateKey ? -1 : 0))
    .slice(0, MAX_NOTED_SESSIONS);
}
