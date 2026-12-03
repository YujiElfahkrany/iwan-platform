import mongoose, { Schema, model, models } from "mongoose";

/** One student who entered one session of a group class. */
export interface ISessionAttendance {
  _id: mongoose.Types.ObjectId;
  classId: mongoose.Types.ObjectId;
  /** Calendar day of the session in the platform timezone (YYYY-MM-DD), the
   * same key the session notes and screenshots use. */
  dateKey: string;
  userId: mongoose.Types.ObjectId;
  /** The name at the time they joined, like a screenshot's "taken by". */
  name: string;
  firstJoinedAt: Date;
}

const SessionAttendanceSchema = new Schema<ISessionAttendance>({
  classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
  dateKey: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  name: { type: String, required: true },
  firstJoinedAt: { type: Date, required: true },
});

// Unique so rejoining, reloading or a token renewal never lists anyone twice.
SessionAttendanceSchema.index({ classId: 1, dateKey: 1, userId: 1 }, { unique: true });

if (process.env.NODE_ENV !== "production" && models.SessionAttendance) {
  delete (models as Record<string, unknown>).SessionAttendance;
}
export const SessionAttendance =
  models.SessionAttendance ??
  model<ISessionAttendance>("SessionAttendance", SessionAttendanceSchema);
