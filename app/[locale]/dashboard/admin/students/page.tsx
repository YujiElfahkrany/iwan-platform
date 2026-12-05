import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";
import { StudentProfile, type IStudentProfile } from "@/models/StudentProfile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StudentsBalanceTable } from "@/components/admin/StudentsBalanceTable";
import { getTranslations } from "next-intl/server";

export default async function AdminStudentsPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") return null;

  const t = await getTranslations("admin");

  await connectDB();
  const students = await User.find({ role: "student", emailVerified: { $ne: false } })
    .select("name email phone gender balance status createdAt paymentReminderSentAt")
    .sort({ createdAt: -1 })
    .lean();
  const profiles = await StudentProfile.find({ userId: { $in: students.map((u) => u._id) } }).lean<IStudentProfile[]>();
  const profileOf = new Map(profiles.map((p) => [p.userId.toString(), p]));

  const data = students.map((u) => {
    const profile = profileOf.get(u._id.toString());
    return {
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      balance: u.balance ?? 0,
      status: u.status ?? "approved",
      createdAt: new Date(u.createdAt).toLocaleDateString(),
      paymentReminderSentAt: u.paymentReminderSentAt ? new Date(u.paymentReminderSentAt).toISOString() : null,
      // Everything the student gave at signup. For the admin only: teachers
      // are shown student names and nothing else.
      details: {
        phone: u.phone ?? null,
        gender: u.gender ?? null,
        age: profile?.age ?? null,
        learningLevel: profile?.learningLevel ?? null,
        subjects: profile?.subjects ?? [],
        languages: profile?.languages ?? [],
        timezone: profile?.timezone ?? null,
        goals: profile?.goals ?? "",
        learningHistory: profile?.learningHistory ?? "",
      },
    };
  });

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("students")}</h1>
        <Badge variant="secondary">{t("total", { n: data.length })}</Badge>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("all_students")}</CardTitle>
        </CardHeader>
        <CardContent>
          <StudentsBalanceTable students={data} renderedAt={new Date().toISOString()} />
        </CardContent>
      </Card>
    </div>
  );
}
