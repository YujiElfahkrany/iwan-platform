// A teacher's view of who is in their class, and taking a student out of it.
import mongoose from "mongoose";
import { Booking } from "@/models/Booking";
import { Class } from "@/models/Class";
import { User } from "@/models/User";
import { unenrollStudentFromClass } from "@/lib/enrollment";
import { refundStudent } from "@/lib/wallet";

type Id = string | mongoose.Types.ObjectId;

export interface RosterStudent {
  id: string;
  name: string;
}

/**
 * The students enrolled in a class, by name. Only names: a teacher has no need
 * for a student's e-mail or phone number to run a class.
 * Returns null when the class does not exist.
 */
export async function listClassStudents(classId: Id): Promise<RosterStudent[] | null> {
  const cls = await Class.findById(classId).select("enrolledStudents").lean<{
    enrolledStudents: mongoose.Types.ObjectId[];
  } | null>();
  if (!cls) return null;
  const users = await User.find({ _id: { $in: cls.enrolledStudents } })
    .select("name")
    .sort({ name: 1 })
    .lean<{ _id: mongoose.Types.ObjectId; name: string }[]>();
  return users.map((u) => ({ id: u._id.toString(), name: u.name }));
}

export interface RemovalResult {
  /** False when the student was not in the class to begin with. */
  removed: boolean;
  /** What went back to the student's balance. */
  refund: number;
}

/**
 * Takes a student out of a class on the teacher's decision: their booking is
 * cancelled (so they can no longer enter the room), their seat is freed, and
 * everything they paid is returned — unlike a student's own cancellation, which
 * keeps a fee, since here leaving was not the student's choice.
 *
 * Each booking is cancelled with its own atomic status flip, so two removals
 * running at once can never refund the same booking twice.
 */
export async function removeStudentFromClass(classId: Id, studentId: Id): Promise<RemovalResult> {
  let refund = 0;
  let cancelled = 0;
  for (;;) {
    const booking = await Booking.findOneAndUpdate(
      { classId, studentId, status: { $in: ["pending", "confirmed"] } },
      { status: "cancelled" }
    );
    if (!booking) break;
    cancelled += 1;
    // Only a confirmed booking was ever charged.
    if (booking.status === "confirmed") refund += booking.pricePaid ?? 0;
  }

  const unenrolled = await unenrollStudentFromClass(classId, studentId);
  if (refund > 0) await refundStudent(studentId, refund);

  return { removed: unenrolled || cancelled > 0, refund };
}
