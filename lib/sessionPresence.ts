// The session log: who was in each lesson, when, and for how long. A person is
// recorded when they enter the room (ask for its token) and then keeps checking
// in from the open call; a missed check-in closes their current stretch.
import mongoose from "mongoose";
import { SessionPresence, type PresenceInterval } from "@/models/SessionPresence";
import { PRESENCE_TIMEOUT_MS, extendIntervals } from "@/lib/presenceRules";
import { User } from "@/models/User";
import { transcriptDateKey } from "@/lib/sessionNotes";
import { chargeHeldSession } from "@/lib/sessionBilling";

/** Conflicting writes (two tabs, a join racing a check-in) are retried this often. */
const MAX_WRITE_ATTEMPTS = 3;

interface PresenceBooking {
  _id: { toString(): string };
  type: "class";
  classId: { toString(): string };
  studentId: { toString(): string };
  teacherId: { toString(): string };
  meetingRoomName: string;
}

/**
 * Which part a viewer plays in a booking's room, or null for someone the log
 * leaves out: a supervising admin is watching, not taking part, and a student
 * entering through another student's booking does not happen (access rules).
 */
export function presenceRole(booking: PresenceBooking, viewerId: string): "teacher" | "student" | null {
  if (booking.teacherId.toString() === viewerId) return "teacher";
  if (booking.studentId.toString() === viewerId) return "student";
  return null;
}

/**
 * Notes that the viewer is in the booking's room now: the join itself and every
 * check-in after it go through here. Does nothing for people the log leaves out.
 * The teacher being in the room is what makes a session held, so their
 * check-ins also charge the students who pay session by session.
 */
export async function recordPresence(
  booking: PresenceBooking,
  viewerId: string,
  now: Date,
): Promise<void> {
  const role = presenceRole(booking, viewerId);
  if (!role) return;
  await writePresence(booking, viewerId, role, now);
  if (role === "teacher") await chargeHeldSession(booking.classId.toString(), now);
}

async function writePresence(
  booking: PresenceBooking,
  viewerId: string,
  role: "teacher" | "student",
  now: Date,
): Promise<void> {
  const key = {
    channel: booking.meetingRoomName,
    dateKey: transcriptDateKey(now),
    userId: new mongoose.Types.ObjectId(viewerId),
  };

  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
    const row = await SessionPresence.findOne(key)
      .select("intervals lastSeenAt")
      .lean<{ intervals: PresenceInterval[]; lastSeenAt: Date } | null>();

    if (!row) {
      // The account's own name, not the session's copy, which may be missing.
      const user = await User.findById(viewerId).select("name").lean<{ name: string } | null>();
      if (!user) throw new Error(`presence: ${viewerId} has no account`);
      try {
        await SessionPresence.create({
          ...key,
          type: booking.type,
          classId: booking.classId.toString(),
          bookingId: booking._id.toString(),
          teacherId: booking.teacherId.toString(),
          role,
          name: user.name,
          firstJoinedAt: now,
          lastSeenAt: now,
          intervals: [{ from: now, to: now }],
        });
        return;
      } catch (err) {
        // Someone else created the row first: go round again and extend it.
        if ((err as { code?: number }).code === 11000) continue;
        throw err;
      }
    }

    // Written only if nobody else wrote since we read, so a stretch is never lost.
    const { matchedCount } = await SessionPresence.updateOne(
      { ...key, lastSeenAt: row.lastSeenAt },
      {
        $set: {
          intervals: extendIntervals(row.intervals, now),
          lastSeenAt: now > row.lastSeenAt ? now : row.lastSeenAt,
        },
      },
    );
    if (matchedCount === 1) return;
  }
  throw new Error(`presence: gave up after ${MAX_WRITE_ATTEMPTS} conflicting writes`);
}

/**
 * Whether any lesson is running right now: someone (teacher or student) in a
 * room checked in within the presence timeout. Admins are never logged, so a
 * supervisor alone in a room does not count.
 */
export async function anyLessonLive(now: Date): Promise<boolean> {
  const since = new Date(now.getTime() - PRESENCE_TIMEOUT_MS);
  return (await SessionPresence.exists({ lastSeenAt: { $gte: since } })) !== null;
}
