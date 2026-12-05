import mongoose, { Schema, model, models } from "mongoose";
import type { DayTime } from "@/lib/schedule";

export interface ICurriculumItem {
  sessionNumber: number;
  assignmentTitle: string;
  description: string;
  maxMarks: number;
}

export interface IClass {
  _id: mongoose.Types.ObjectId;
  teacherId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  subject: string;
  startTime: Date;
  endTime: Date;
  price: number;
  maxStudents: number;
  enrolledStudents: mongoose.Types.ObjectId[];
  meetingRoomName: string;
  status: "open" | "full" | "completed" | "cancelled";
  totalSessions: number;
  curriculum: ICurriculumItem[];
  daysOfWeek: string[];
  /** A weekday's own time, for the days that differ from the first session's.
   *  See DayTime in lib/schedule.ts. Absent on classes saved before it existed. */
  dayTimes?: DayTime[];
  reminderSentAt?: Date;
  /** R2 object key of the wide artwork (cards, link previews); absent until one is made. */
  imageKey?: string;
  /** R2 object key of the tall cut of the same artwork, for the home carousel. */
  imageTallKey?: string;
  /** Version stamp of imageKey, used to bust caches of the public image URL. */
  imageUpdatedAt?: Date;
  /** Kept off every class list; students find it through the invite link. */
  isPrivate: boolean;
  /** The secret part of the invite link; set while the class is private. */
  inviteCode?: string;
}

const CurriculumItemSchema = new Schema<ICurriculumItem>(
  {
    sessionNumber: { type: Number, required: true },
    assignmentTitle: { type: String, required: true },
    description: { type: String, default: "" },
    maxMarks: { type: Number, required: true },
  },
  { _id: false }
);

const DayTimeSchema = new Schema<DayTime>(
  {
    day: { type: String, required: true },
    startUtcMinute: { type: Number, required: true },
    durationMinutes: { type: Number, required: true },
  },
  { _id: false }
);

const ClassSchema = new Schema<IClass>(
  {
    teacherId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true },
    description: { type: String, default: "" },
    subject: { type: String, required: true },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    price: { type: Number, required: true },
    maxStudents: { type: Number, required: true },
    enrolledStudents: [{ type: Schema.Types.ObjectId, ref: "User" }],
    meetingRoomName: { type: String, required: true },
    status: { type: String, enum: ["open", "full", "completed", "cancelled"], default: "open" },
    totalSessions: { type: Number, default: 1 },
    curriculum: { type: [CurriculumItemSchema], default: [] },
    daysOfWeek: { type: [String], default: [] },
    dayTimes: { type: [DayTimeSchema], default: [] },
    reminderSentAt: { type: Date },
    imageKey: { type: String },
    imageTallKey: { type: String },
    imageUpdatedAt: { type: Date },
    isPrivate: { type: Boolean, default: false },
    inviteCode: { type: String },
  },
  { timestamps: true }
);

ClassSchema.index({ teacherId: 1, startTime: 1 });
ClassSchema.index({ subject: 1, startTime: 1 });
ClassSchema.index({ inviteCode: 1 }, { unique: true, sparse: true });

if (process.env.NODE_ENV !== "production" && models.Class) {
  delete (models as Record<string, unknown>).Class;
}
export const Class = models.Class ?? model<IClass>("Class", ClassSchema);
