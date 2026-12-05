import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Booking } from "@/models/Booking";
import { Class } from "@/models/Class";
import { User } from "@/models/User";
import { studentClassPrice } from "@/lib/pricing";
import { enrollStudentInClass, unenrollStudentFromClass } from "@/lib/enrollment";
import { nextSessionCharge } from "@/lib/sessionBillingRules";
import { canSeeClass } from "@/lib/classInvite";

export async function GET(_req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    await connectDB();
    const filter =
      session.user.role === "teacher"
        ? { teacherId: session.user.id }
        : { studentId: session.user.id };
    const bookings = await Booking.find(filter).sort({ createdAt: -1 }).lean();
    return NextResponse.json(
      bookings.map((b) => ({
        ...b,
        _id: b._id.toString(),
        studentId: b.studentId.toString(),
        teacherId: b.teacherId.toString(),
        classId: b.classId?.toString(),
      }))
    );
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "student") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await connectDB();
    const { classId, useCredits, payLater, inviteCode } = await req.json();
    if (!classId) return NextResponse.json({ error: "Missing class" }, { status: 400 });
    // Paying later: the student is enrolled now and their balance may go
    // below zero until they top up.
    const onCredit = payLater === true;

    // Fast-path rejection; the atomic enroll below is the authoritative guard.
    const cls = await Class.findById(classId);
    // A private class is joined only through its invite link.
    if (!cls || !canSeeClass(cls, session.user, inviteCode)) {
      return NextResponse.json({ error: "Class not found" }, { status: 404 });
    }
    if (cls.enrolledStudents.length >= cls.maxStudents) {
      return NextResponse.json({ error: "Class is full" }, { status: 400 });
    }
    const meetingRoomName = cls.meetingRoomName;
    const teacherId = cls.teacherId.toString();
    // The cost is computed server-side (teacher rate + commission), never taken from the client.
    const cost = studentClassPrice(cls.price);

    // Credits-based enrolment. Nothing is charged now: each session is charged
    // as it is held (lib/sessionBilling.ts). Enrolling still needs a balance
    // covering the whole class, unless the student chose to pay later.
    if (useCredits) {
      if (!onCredit) {
        const student = await User.findById(session.user.id).select("balance").lean<{ balance: number } | null>();
        if (!student) return NextResponse.json({ error: "User not found" }, { status: 404 });
        if (student.balance < cost) {
          return NextResponse.json({ error: `Insufficient balance. You have ${student.balance} LE but need ${cost} LE.` }, { status: 400 });
        }
      }

      // Claim the seat atomically, so a race between students can never overbook.
      const { enrolled } = await enrollStudentInClass(classId, session.user.id);
      if (!enrolled) {
        return NextResponse.json({ error: "Class is full" }, { status: 400 });
      }

      let booking;
      try {
        booking = await Booking.create({
          studentId: session.user.id,
          teacherId,
          type: "class",
          classId,
          meetingRoomName,
          status: "confirmed",
          billing: "per_session",
          fullPrice: cost,
          pricePaid: 0,
          sessionsCharged: 0,
          chargedDays: [],
        });
      } catch (err) {
        // Give the seat back: without a booking the student could not enter it.
        await unenrollStudentFromClass(classId, session.user.id);
        throw err;
      }

      return NextResponse.json(
        { id: booking._id.toString(), confirmed: true, sessionPrice: nextSessionCharge(cost, cls.totalSessions, 0) },
        { status: 201 }
      );
    }

    // Legacy pending booking (for any future payment flow)
    const booking = await Booking.create({
      studentId: session.user.id,
      teacherId,
      type: "class",
      classId,
      meetingRoomName,
      status: "pending",
    });

    return NextResponse.json({ id: booking._id.toString() }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
