import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";
import { TeacherProfile } from "@/models/TeacherProfile";

export async function GET() {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await connectDB();
  const teachers = await User.find({ role: "teacher", emailVerified: { $ne: false } })
    .select("name email phone gender status createdAt")
    .sort({ createdAt: -1 })
    .lean();

  const profiles = await TeacherProfile.find({
    userId: { $in: teachers.map((t) => t._id) },
  }).lean();

  const profileMap = Object.fromEntries(profiles.map((p) => [p.userId.toString(), p]));

  return NextResponse.json(
    teachers.map((t) => {
      const profile = profileMap[t._id.toString()];
      return {
        id: t._id.toString(),
        name: t.name,
        email: t.email,
        status: t.status ?? "approved",
        subjects: profile?.subjects ?? [],
        hourlyRate: profile?.hourlyRate ?? null,
        createdAt: new Date(t.createdAt).toLocaleDateString(),
        // Everything the teacher gave at signup, for the admin's eyes. The
        // credential document is left out: it is a whole file, and the
        // teacher's profile page already links to it.
        details: {
          phone: t.phone ?? null,
          gender: t.gender ?? null,
          experienceYears: profile?.experienceYears ?? null,
          qualifications: profile?.qualifications ?? [],
          certifications: profile?.certifications ?? [],
          languages: profile?.languages ?? [],
          timezone: profile?.timezone ?? null,
          bio: profile?.bio ?? "",
          hasCredential: Boolean(profile?.credentialImage),
        },
      };
    })
  );
}
