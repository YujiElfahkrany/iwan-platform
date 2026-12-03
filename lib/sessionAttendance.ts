// Who came to each session of a group class, shown with that day's notes.
// A student counts as present once they enter the room (ask for its token).
import { SessionAttendance } from "@/models/SessionAttendance";
import { User } from "@/models/User";
import { transcriptDateKey } from "@/lib/sessionNotes";

interface AttendedBooking {
  type: string;
  classId?: { toString(): string } | null;
  studentId: { toString(): string };
}

/**
 * Only the booking's own student is counted, and only in a group class: the
 * teacher is known already, a visiting admin is supervising rather than
 * attending, and 1-on-1 lessons have no class notes to show it in.
 */
export function countsAsAttendance(booking: AttendedBooking, viewerId: string): boolean {
  return booking.type === "class" && !!booking.classId && booking.studentId.toString() === viewerId;
}

/** Notes that this student entered today's session; repeat calls change nothing. */
export async function recordAttendance(
  booking: AttendedBooking,
  viewerId: string,
  now: Date,
): Promise<void> {
  if (!booking.classId || !countsAsAttendance(booking, viewerId)) return;
  // The account's own name, not the session's copy, which may be missing.
  const user = await User.findById(viewerId).select("name").lean<{ name: string } | null>();
  if (!user) throw new Error(`attendance: student ${viewerId} has no account`);
  try {
    await SessionAttendance.updateOne(
      { classId: booking.classId.toString(), dateKey: transcriptDateKey(now), userId: viewerId },
      { $setOnInsert: { name: user.name, firstJoinedAt: now } },
      { upsert: true },
    );
  } catch (err) {
    // Two joins at the same moment (camera and a token renewal) both try to
    // insert; the loser hits the unique index, and the student is listed already.
    if ((err as { code?: number }).code === 11000) return;
    throw err;
  }
}
