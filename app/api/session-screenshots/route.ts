import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import sharp from "sharp";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Booking } from "@/models/Booking";
import { SessionScreenshot } from "@/models/SessionScreenshot";
import { isR2Configured, putObject } from "@/lib/r2";
import { canJoinSession } from "@/lib/sessionAccess";
import { transcriptDateKey } from "@/lib/sessionNotes";
import {
  MAX_SCREENSHOTS_PER_SESSION,
  MAX_SCREENSHOT_BYTES,
  MAX_SCREENSHOT_PIXELS,
  SCREENSHOT_CONTENT_TYPE,
  SCREENSHOT_MAX_HEIGHT,
  SCREENSHOT_MAX_WIDTH,
  buildScreenshotKey,
} from "@/lib/sessionScreenshots";

/**
 * Someone in a class room pressed the screenshot button: keep the picture with
 * that class's notes for today. Sent as multipart form data: "bookingId" and
 * the picture under "file".
 */
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isR2Configured()) {
      return NextResponse.json({ error: "Screenshots are not configured" }, { status: 503 });
    }

    const form = await req.formData();
    const bookingId = form.get("bookingId");
    const file = form.get("file");
    if (typeof bookingId !== "string" || !mongoose.Types.ObjectId.isValid(bookingId)) {
      return NextResponse.json({ error: "Invalid booking" }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }
    if (file.size > MAX_SCREENSHOT_BYTES) {
      return NextResponse.json({ error: "File is too large" }, { status: 413 });
    }

    await connectDB();
    const booking = await Booking.findById(bookingId).lean();
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    // Same bar as entering the room: only someone who may be in it can add to
    // what the whole class will see.
    if (!canJoinSession(booking, session.user)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (booking.type !== "class" || !booking.classId) {
      return NextResponse.json({ error: "Screenshots are only kept for class sessions" }, { status: 400 });
    }

    // The day comes from the server clock, so a client cannot file a picture
    // under another session.
    const dateKey = transcriptDateKey(new Date());
    const classId = booking.classId.toString();
    const takenToday = await SessionScreenshot.countDocuments({ classId: booking.classId, dateKey });
    if (takenToday >= MAX_SCREENSHOTS_PER_SESSION) {
      return NextResponse.json({ error: "Screenshot limit reached for this session" }, { status: 429 });
    }

    // Re-encoded rather than stored as sent: whatever arrives, what the class
    // later opens is a plain JPEG of bounded size.
    let picture: Buffer;
    try {
      picture = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: MAX_SCREENSHOT_PIXELS })
        .resize({
          width: SCREENSHOT_MAX_WIDTH,
          height: SCREENSHOT_MAX_HEIGHT,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: 82 })
        .toBuffer();
    } catch (err) {
      // A file sharp cannot read is the uploader's problem, not a server fault.
      console.error("Rejected session screenshot:", err);
      return NextResponse.json({ error: "Unsupported image" }, { status: 415 });
    }

    const id = new mongoose.Types.ObjectId();
    const key = buildScreenshotKey(classId, dateKey, id.toString());
    await putObject(key, picture, SCREENSHOT_CONTENT_TYPE);
    await SessionScreenshot.create({
      _id: id,
      classId: booking.classId,
      dateKey,
      key,
      takenBy: session.user.id,
      // From the session, never the request: nobody signs a picture as someone else.
      takenByName: session.user.name ?? "Participant",
    });

    return NextResponse.json({ id: id.toString() }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
