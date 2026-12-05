import { parseDayTimes } from "@/lib/schedule";
import { NextRequest, NextResponse, after } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Class, type IClass } from "@/models/Class";
import { canSeeTeacherPrices } from "@/lib/pricing";
import { generateRoomName } from "@/lib/video";
import { serializeClass } from "@/lib/classResponse";
import { ensureClassImage } from "@/lib/classImage";
import { listedClassCondition, newInviteCode } from "@/lib/classInvite";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const viewer = session.user;
    const toJson = (cls: IClass) => serializeClass(cls, canSeeTeacherPrices(viewer, cls.teacherId.toString()));

    await connectDB();
    const { searchParams } = new URL(req.url);
    const teacherId = searchParams.get("teacherId");
    const subject = searchParams.get("subject");
    const enrolled = searchParams.get("enrolled");
    const mine = searchParams.get("mine");
    const filter: Record<string, unknown> = {};
    if (teacherId) filter.teacherId = teacherId;
    if (subject) filter.subject = subject;

    // Teacher's own classes: no startTime cutoff, so past/today classes remain visible
    if (mine === "true") {
      if (session.user.role !== "teacher") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const classes = await Class.find({ teacherId: session.user.id }).sort({ startTime: -1 }).lean();
      // The teacher's own list is the one place the invite code goes, for the invite link.
      return NextResponse.json(classes.map((cls) => ({ ...toJson(cls), inviteCode: cls.inviteCode ?? null })));
    }

    if (enrolled === "true") {
      const studentObjId = new mongoose.Types.ObjectId(session.user.id);
      filter.enrolledStudents = studentObjId;
      const classes = await Class.find(filter).sort({ startTime: 1 }).lean();
      return NextResponse.json(classes.map(toJson));
    }

    // Visibility is status-based: recurring courses stay listed after their first session starts.
    // Private classes appear only to their students and to whoever holds the invite code.
    const classes = await Class.find({
      ...filter,
      status: { $in: ["open", "full"] },
      ...listedClassCondition(session.user.id, searchParams.get("invite")),
    })
      .sort({ startTime: 1 })
      .lean();
    return NextResponse.json(classes.map(toJson));
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "teacher") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await connectDB();
    const body = await req.json();
    const dayTimes = parseDayTimes(body.dayTimes ?? [], Array.isArray(body.daysOfWeek) ? body.daysOfWeek : []);
    if (!dayTimes) return NextResponse.json({ error: "Invalid day times" }, { status: 400 });
    const cls = await Class.create({
      ...body,
      dayTimes,
      // Fields below must win over anything in the client body.
      isPrivate: body.isPrivate === true,
      inviteCode: body.isPrivate === true ? newInviteCode() : undefined,
      teacherId: session.user.id,
      meetingRoomName: generateRoomName("class"),
      enrolledStudents: [],
    });
    // Drawing the card picture takes several seconds and nothing on the teacher's
    // screen waits for it, so it runs after the response is sent.
    after(() =>
      ensureClassImage({
        id: cls._id.toString(),
        title: cls.title,
        subject: cls.subject,
        description: cls.description,
      })
    );

    return NextResponse.json({ id: cls._id.toString() }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
