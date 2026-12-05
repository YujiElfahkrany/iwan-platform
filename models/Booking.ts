import mongoose, { Schema, model, models } from "mongoose";

export interface IBooking {
  _id: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  teacherId: mongoose.Types.ObjectId;
  /** Always "class": the platform has no other kind of booking. */
  type: "class";
  classId: mongoose.Types.ObjectId;
  status: "pending" | "confirmed" | "completed" | "cancelled";
  /** What the student has paid so far; for a per-session booking it grows
   *  with every session held. */
  pricePaid?: number;
  /** "per_session": charged session by session as they are held. Absent on
   *  bookings from before, which were charged in full at enrolment. */
  billing?: "per_session";
  /** The class price when the student enrolled; the sessions add up to it. */
  fullPrice?: number;
  sessionsCharged?: number;
  /** Platform-timezone days (YYYY-MM-DD) already charged, so a session is
   *  never charged twice. */
  chargedDays?: string[];
  stripePaymentIntentId?: string;
  stripeSessionId?: string;
  stripePaymentStatus?: string;
  meetingRoomName: string;
  createdAt: Date;
}

const BookingSchema = new Schema<IBooking>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    teacherId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["class"], required: true },
    classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    status: {
      type: String,
      enum: ["pending", "confirmed", "completed", "cancelled"],
      default: "pending",
    },
    pricePaid: { type: Number, min: 0 },
    billing: { type: String, enum: ["per_session"] },
    fullPrice: { type: Number, min: 0 },
    sessionsCharged: { type: Number },
    chargedDays: { type: [String], default: undefined },
    stripePaymentIntentId: { type: String },
    stripeSessionId: { type: String },
    stripePaymentStatus: { type: String },
    meetingRoomName: { type: String, required: true },
  },
  { timestamps: true }
);

BookingSchema.index({ studentId: 1, status: 1 });
BookingSchema.index({ teacherId: 1, status: 1 });
BookingSchema.index({ classId: 1, status: 1 });

export const Booking = models.Booking ?? model<IBooking>("Booking", BookingSchema);
