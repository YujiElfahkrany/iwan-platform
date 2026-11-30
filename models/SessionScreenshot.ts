import mongoose, { Schema, model, models } from "mongoose";

export interface ISessionScreenshot {
  _id: mongoose.Types.ObjectId;
  classId: mongoose.Types.ObjectId;
  /** Calendar day of the session in the platform timezone (YYYY-MM-DD), the
   * same key the session notes use, so both land under one day. */
  dateKey: string;
  /** Storage key of the picture. */
  key: string;
  takenBy: string;
  takenByName: string;
  createdAt: Date;
}

const SessionScreenshotSchema = new Schema<ISessionScreenshot>(
  {
    classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    dateKey: { type: String, required: true },
    key: { type: String, required: true },
    // A plain string: the admin account's id is not a database id.
    takenBy: { type: String, required: true },
    takenByName: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

SessionScreenshotSchema.index({ classId: 1, dateKey: 1, createdAt: 1 });

if (process.env.NODE_ENV !== "production" && models.SessionScreenshot) {
  delete (models as Record<string, unknown>).SessionScreenshot;
}
export const SessionScreenshot =
  models.SessionScreenshot ??
  model<ISessionScreenshot>("SessionScreenshot", SessionScreenshotSchema);
