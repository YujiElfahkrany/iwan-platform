import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Booking } from "@/models/Booking";
import { SessionTranscript } from "@/models/SessionTranscript";
import { mergeSessionDays } from "@/lib/sessionScreenshots";
import { readViewerLocale } from "@/lib/viewerLocale";
import { MAX_NOTED_SESSIONS, canReadLessonNotes, noteForViewer, type NoteStatus, type SessionNote } from "@/lib/sessionNotes";

/**
 * Session notes of one 1-on-1 lesson, in the viewer's language. A group class's
 * notes are read through its class instead, since its bookings share one room.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid booking" }, { status: 400 });
    }

    await connectDB();
    const booking = await Booking.findById(id).lean();
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    if (!canReadLessonNotes(booking, session.user.id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const locale = readViewerLocale(req.nextUrl.searchParams.get("locale"));
    // The projection never includes the transcript lines themselves.
    const sessions = (await SessionTranscript.find({ channel: booking.meetingRoomName })
      .select("dateKey noteStatus note reviewStatus")
      .sort({ dateKey: -1 })
      .limit(MAX_NOTED_SESSIONS)
      .lean()) as {
      _id: mongoose.Types.ObjectId;
      dateKey: string;
      noteStatus: NoteStatus;
      note?: SessionNote;
      reviewStatus?: "awaiting" | "approved";
    }[];
    // The teacher reviews the notes; the student reads them once approved.
    const isTeacher = booking.teacherId.toString() === session.user.id;

    return NextResponse.json({
      // No pictures or attendance list: screenshots are a group-class feature,
      // and who attended a 1-on-1 lesson goes without saying.
      sessions: mergeSessionDays(
        sessions.map((s) => noteForViewer(s, locale, isTeacher)),
        [],
        [],
      ),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
