// Charging enrolled students for a class session when it is held. A session
// counts as held when its teacher is in the room on a day the class is
// scheduled; every teacher check-in calls this, and each booking is charged at
// most once per day, so repeated calls cost one cheap query.
import mongoose from "mongoose";
import { Booking } from "@/models/Booking";
import { Class } from "@/models/Class";
import { chargeStudentOnCredit } from "@/lib/wallet";
import { classSessionOnDay, type ClassSchedule } from "@/lib/schedule";
import { transcriptDateKey } from "@/lib/sessionNotes";
import { nextSessionCharge } from "@/lib/sessionBillingRules";

type Id = string | mongoose.Types.ObjectId;

/**
 * Charges each confirmed per-session booking of the class for today's
 * session. The charge may take a balance below zero, like paying later.
 * Returns how many bookings were charged.
 *
 * Each booking is claimed first (day recorded, count and amount paid raised,
 * only if it still has the count we read), then the balance is charged; if
 * that fails the claim is undone, so the next check-in tries again.
 */
export async function chargeHeldSession(classId: Id, now: Date): Promise<number> {
  const day = transcriptDateKey(now);
  const due = await Booking.find({ classId, status: "confirmed", billing: "per_session", chargedDays: { $ne: day } })
    .select("studentId fullPrice sessionsCharged")
    .lean<{ _id: mongoose.Types.ObjectId; studentId: mongoose.Types.ObjectId; fullPrice: number; sessionsCharged?: number }[]>();
  if (due.length === 0) return 0;

  const cls = await Class.findById(classId)
    .select("startTime endTime daysOfWeek dayTimes totalSessions")
    .lean<(ClassSchedule & { totalSessions: number }) | null>();
  if (!cls) throw new Error(`session billing: class ${classId} not found`);
  // The teacher may open the room on a day without a session (to prepare, or
  // to meet one student); that is not a session the class pays for.
  if (!classSessionOnDay(cls, now)) return 0;

  let charged = 0;
  for (const booking of due) {
    const count = booking.sessionsCharged ?? 0;
    const amount = nextSessionCharge(booking.fullPrice, cls.totalSessions, count);
    if (amount === 0) continue; // every session paid, or a free class
    const claimed = await Booking.updateOne(
      { _id: booking._id, status: "confirmed", chargedDays: { $ne: day }, sessionsCharged: booking.sessionsCharged },
      { $push: { chargedDays: day }, $inc: { sessionsCharged: 1, pricePaid: amount } }
    );
    if (claimed.modifiedCount === 0) continue; // another check-in got there first
    try {
      if ((await chargeStudentOnCredit(booking.studentId, amount)) === null) {
        throw new Error(`session billing: student ${booking.studentId} has no account`);
      }
      charged += 1;
    } catch (err) {
      await Booking.updateOne({ _id: booking._id }, { $pull: { chargedDays: day }, $inc: { sessionsCharged: -1, pricePaid: -amount } });
      throw err;
    }
  }
  return charged;
}
