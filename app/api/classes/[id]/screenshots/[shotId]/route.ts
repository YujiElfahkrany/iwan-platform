import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Class } from "@/models/Class";
import { SessionScreenshot, type ISessionScreenshot } from "@/models/SessionScreenshot";
import { deleteObject, getObjectBytes } from "@/lib/r2";
import { SCREENSHOT_CONTENT_TYPE, canReadClassNotes } from "@/lib/sessionScreenshots";

type Params = Promise<{ id: string; shotId: string }>;

interface Found {
  screenshot: ISessionScreenshot;
  isTeacher: boolean;
  canRead: boolean;
}

/** The picture named in the URL and what the caller may do with it. */
async function findScreenshot(params: Params): Promise<Found | NextResponse> {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, shotId } = await params;
  if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(shotId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await connectDB();
  const [cls, screenshot] = await Promise.all([
    Class.findById(id, { teacherId: 1, enrolledStudents: 1 }).lean(),
    // Looked up by class too, so a picture cannot be reached through a class
    // the caller happens to belong to.
    SessionScreenshot.findOne({ _id: shotId, classId: id }).lean<ISessionScreenshot | null>(),
  ]);
  if (!cls || !screenshot) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return {
    screenshot,
    isTeacher: cls.teacherId.toString() === session.user.id,
    canRead: canReadClassNotes(cls, session.user.id),
  };
}

/** The picture itself, for the class's teacher and enrolled students. */
export async function GET(_req: NextRequest, { params }: { params: Params }) {
  try {
    const found = await findScreenshot(params);
    if (found instanceof NextResponse) return found;
    if (!found.canRead) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const bytes = await getObjectBytes(found.screenshot.key);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": SCREENSHOT_CONTENT_TYPE,
        // A stored picture never changes, but it is the class's own: the
        // browser may keep it, shared caches may not.
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/** Remove a picture from the notes. The class's teacher only. */
export async function DELETE(_req: NextRequest, { params }: { params: Params }) {
  try {
    const found = await findScreenshot(params);
    if (found instanceof NextResponse) return found;
    if (!found.isTeacher) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    // The record goes first: a leftover file only costs storage, a leftover
    // record would show a broken picture.
    await SessionScreenshot.deleteOne({ _id: found.screenshot._id });
    await deleteObject(found.screenshot.key).catch((err) =>
      console.error(`Failed to delete screenshot ${found.screenshot.key}:`, err)
    );
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
