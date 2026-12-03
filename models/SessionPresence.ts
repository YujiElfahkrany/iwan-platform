import mongoose, { Schema, model, models } from "mongoose";
import type { Stretch } from "@/lib/presenceRules";

export type PresenceInterval = Stretch;

/**
 * One person's time in one session: a room on one calendar day. The session
 * log of a lesson is the set of these rows sharing its channel and day.
 */
export interface ISessionPresence {
  _id: mongoose.Types.ObjectId;
  /** The Agora channel (the booking's meeting room); a group class's bookings share it. */
  channel: string;
  /** Calendar day of the session in the platform timezone (YYYY-MM-DD). */
  dateKey: string;
  type: "1on1" | "class";
  /** Set for group classes only. */
  classId?: mongoose.Types.ObjectId;
  /** The booking this person entered through. */
  bookingId: mongoose.Types.ObjectId;
  teacherId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  role: "teacher" | "student";
  /** The account's name when they first joined that day. */
  name: string;
  firstJoinedAt: Date;
  lastSeenAt: Date;
  /** Oldest first; a new one starts after a gap longer than the presence timeout. */
  intervals: PresenceInterval[];
}

const IntervalSchema = new Schema<PresenceInterval>(
  { from: { type: Date, required: true }, to: { type: Date, required: true } },
  { _id: false }
);

const SessionPresenceSchema = new Schema<ISessionPresence>({
  channel: { type: String, required: true },
  dateKey: { type: String, required: true },
  type: { type: String, enum: ["1on1", "class"], required: true },
  classId: { type: Schema.Types.ObjectId, ref: "Class" },
  bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
  teacherId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: ["teacher", "student"], required: true },
  name: { type: String, required: true },
  firstJoinedAt: { type: Date, required: true },
  lastSeenAt: { type: Date, required: true },
  intervals: { type: [IntervalSchema], default: [] },
});

// One row per person per session: rejoining extends it instead of adding rows.
SessionPresenceSchema.index({ channel: 1, dateKey: 1, userId: 1 }, { unique: true });
// The platform-fee count and the class notes look sessions up by class.
SessionPresenceSchema.index({ classId: 1, dateKey: 1 });
// The home page asks "is anyone in a lesson right now?" on every visit.
SessionPresenceSchema.index({ lastSeenAt: 1 });

if (process.env.NODE_ENV !== "production" && models.SessionPresence) {
  delete (models as Record<string, unknown>).SessionPresence;
}
export const SessionPresence =
  models.SessionPresence ?? model<ISessionPresence>("SessionPresence", SessionPresenceSchema);
