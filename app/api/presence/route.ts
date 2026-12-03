import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Booking } from "@/models/Booking";
import { canJoinSession } from "@/lib/sessionAccess";
import { recordPresence } from "@/lib/sessionPresence";

// An open call checks in here about once a minute, which is how the session
// log knows how long each person stayed and when they dropped out.
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { bookingId } = await req.json();
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return NextResponse.json({ error: "Invalid booking" }, { status: 400 });
    }

    await connectDB();
    const booking = await Booking.findById(bookingId).lean();
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    // Same bar as entering the room: nobody logs time in a lesson they cannot join.
    if (!canJoinSession(booking, session.user)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // The server's clock, never the client's: a participant cannot stretch
    // or move their own stay.
    await recordPresence(booking, session.user.id, new Date());
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
