import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { RtcTokenBuilder, RtcRole, RtmTokenBuilder } from "agora-token";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Booking } from "@/models/Booking";
import { screenUidFor } from "@/lib/screenShare";
import { canJoinSession } from "@/lib/sessionAccess";
import { recordAttendance } from "@/lib/sessionAttendance";

const TOKEN_TTL_SECONDS = 60 * 60 * 3; // 3 hours, covers any session length

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const appId = process.env.NEXT_PUBLIC_AGORA_APP_ID;
    const appCertificate = process.env.AGORA_APP_CERTIFICATE;
    if (!appId || !appCertificate) {
      return NextResponse.json({ error: "Agora is not configured" }, { status: 500 });
    }

    const { bookingId, screen } = await req.json();
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return NextResponse.json({ error: "Invalid booking" }, { status: 400 });
    }

    await connectDB();
    const booking = await Booking.findById(bookingId).lean();
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

    if (!canJoinSession(booking, session.user)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const channel = booking.meetingRoomName;
    // A screen share joins as a second connection under its own id, so the
    // camera connection can keep sending the camera.
    const uid = screen === true ? screenUidFor(session.user.id) : session.user.id; // string user account

    const token = RtcTokenBuilder.buildTokenWithUserAccount(
      appId,
      appCertificate,
      channel,
      uid,
      RtcRole.PUBLISHER,
      TOKEN_TTL_SECONDS,
      TOKEN_TTL_SECONDS
    );

    if (screen === true) return NextResponse.json({ appId, channel, token, uid });

    // Entering the room (not a screen share, which is the same person again)
    // is what puts a student on the day's attendance in the class notes.
    // A failed write is logged, not returned: a missing attendance line is a
    // smaller harm than a student who cannot get into their class.
    try {
      await recordAttendance(booking, session.user.id, new Date());
    } catch (err) {
      console.error("attendance: could not record a join", err);
    }

    // Separate RTM token: captions are broadcast over the RTM signalling
    // channel, which does not accept the RTC token.
    const rtmToken = RtmTokenBuilder.buildToken(appId, appCertificate, uid, TOKEN_TTL_SECONDS);

    return NextResponse.json({ appId, channel, token, rtmToken, uid });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
