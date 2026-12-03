import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Class } from "@/models/Class";
import { SessionTranscript } from "@/models/SessionTranscript";
import { SessionScreenshot } from "@/models/SessionScreenshot";
import { SessionPresence } from "@/models/SessionPresence";
import { canReadClassNotes, mergeSessionDays } from "@/lib/sessionScreenshots";
import { readViewerLocale } from "@/lib/viewerLocale";
import { MAX_NOTED_SESSIONS, noteForViewer, type NoteStatus, type SessionNote } from "@/lib/sessionNotes";

/** The projection this route reads: never the transcript lines themselves. */
interface NotedSession {
  _id: mongoose.Types.ObjectId;
  dateKey: string;
  noteStatus: NoteStatus;
  note?: SessionNote;
  reviewStatus?: "awaiting" | "approved";
}

/**
 * Session notes of one group class, already reduced to the viewer's language,
 * together with the screen pictures taken and the students who came each day.
 * The stored document holds all three translations plus (until the notes are
 * generated) the raw speech of every participant — none of that leaves here.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid class" }, { status: 400 });
    }

    await connectDB();
    const cls = await Class.findById(id).lean();
    if (!cls) return NextResponse.json({ error: "Class not found" }, { status: 404 });

    if (!canReadClassNotes(cls, session.user.id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const locale = readViewerLocale(req.nextUrl.searchParams.get("locale"));
    // The teacher reviews the notes; students read them once approved.
    const isTeacher = cls.teacherId.toString() === session.user.id;

    // Notes are keyed by Agora channel, which for a class is its meeting room.
    // dateKey is YYYY-MM-DD, so a lexical descending sort is newest first. The
    // limit bounds the response: a channel with many session days must not turn
    // one request into megabytes of notes.
    const sessions = (await SessionTranscript.find({ channel: cls.meetingRoomName })
      .select("dateKey noteStatus note reviewStatus")
      .sort({ dateKey: -1 })
      .limit(MAX_NOTED_SESSIONS)
      .lean()) as NotedSession[];

    // Pictures taken of the teacher's screen, oldest first within a day. Only
    // ids leave here; the picture is fetched through its own guarded route.
    const screenshots = (await SessionScreenshot.find({ classId: cls._id })
      .select("dateKey takenByName")
      .sort({ createdAt: 1 })
      .lean()) as { _id: mongoose.Types.ObjectId; dateKey: string; takenByName: string }[];

    // Names only: who came is all the notes need to say.
    const attendance = (await SessionPresence.find({ classId: cls._id, role: "student" })
      .select("dateKey name")
      .lean()) as { dateKey: string; name: string }[];

    return NextResponse.json({
      sessions: mergeSessionDays(
        sessions.map((s) => noteForViewer(s, locale, isTeacher)),
        screenshots.map((shot) => ({
          id: shot._id.toString(),
          dateKey: shot.dateKey,
          takenByName: shot.takenByName,
        })),
        attendance.map((person) => ({ dateKey: person.dateKey, name: person.name })),
      ),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
