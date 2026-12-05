import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";
import { TeacherProfile } from "@/models/TeacherProfile";

export async function GET(req: NextRequest) {
  try {

    await connectDB();
    const { searchParams } = new URL(req.url);
    const subject = searchParams.get("subject");
    const language = searchParams.get("language");

    const filter: Record<string, unknown> = {};
    if (subject) filter.subjects = subject;
    if (language) filter.languages = language;

    // Profiles saved while teachers had an hourly rate still carry it; it is
    // left out so the list cannot hand it on.
    const profiles = await TeacherProfile.find(filter, { hourlyRate: 0 }).lean();
    const userIds = profiles.map((p) => p.userId);
    const users = await User.find({ _id: { $in: userIds } }).lean();
    const userMap = Object.fromEntries(users.map((u) => [u._id.toString(), u]));

    const teachers = profiles.map((p) => ({
      ...p,
      _id: p._id.toString(),
      userId: p.userId.toString(),
      user: userMap[p.userId.toString()] ? {
        name: userMap[p.userId.toString()].name,
        avatar: userMap[p.userId.toString()].avatar,
      } : null,
    }));

    return NextResponse.json(teachers);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
