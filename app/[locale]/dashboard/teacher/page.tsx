import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Booking } from "@/models/Booking";
import { TeacherProfile } from "@/models/TeacherProfile";
import { Class } from "@/models/Class";
import { Slot } from "@/models/Slot";
import { User } from "@/models/User";
import { channelsWithRecordings } from "@/lib/recordingStore";
import { sessionJoinInfo } from "@/lib/schedule";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RecordingsLink } from "@/components/dashboard/RecordingsLink";
import { Link } from "@/i18n/navigation";
import { CalendarDays, Star, Clock, Wallet, Video } from "lucide-react";
import { format } from "date-fns";
import { TeacherProfileCard } from "@/components/teacher/ProfileCard";
import { getTranslations } from "next-intl/server";
import { teacherClassEarnings } from "@/lib/pricing";
import { TodoList, type TodoItem } from "@/components/layout/TodoList";
import { countTeacherTodo } from "@/lib/dashboardTodo";
import { LocalDate } from "@/components/LocalDate";
import { Price } from "@/components/money/ViewerCurrency";

export default async function TeacherOverviewPage() {
  const session = await auth();
  if (!session?.user) return null;
  const t = await getTranslations("teacher");
  const tSession = await getTranslations("session");

  await connectDB();
  const [bookings, profile, completedClasses] = await Promise.all([
    Booking.find({ teacherId: session.user.id, status: "confirmed" })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    TeacherProfile.findOne({ userId: session.user.id }).lean(),
    Class.find(
      { teacherId: session.user.id, status: "completed" },
      { price: 1, enrolledStudents: 1 }
    ).lean(),
  ]);

  const earnings = completedClasses.reduce(
    (sum, c) => sum + teacherClassEarnings(c.price) * c.enrolledStudents.length,
    0
  );

  const slotIds = bookings.filter((b) => b.slotId).map((b) => b.slotId!.toString());
  const classIds = bookings.filter((b) => b.classId).map((b) => b.classId!.toString());
  const studentIds = [...new Set(bookings.map((b) => b.studentId.toString()))];
  const [slots, classDocs, students] = await Promise.all([
    Slot.find({ _id: { $in: slotIds } }).lean(),
    Class.find({ _id: { $in: classIds } }, { startTime: 1, endTime: 1, daysOfWeek: 1, dayTimes: 1, title: 1 }).lean(),
    User.find({ _id: { $in: studentIds } }, { name: 1 }).lean(),
  ]);
  const slotMap = Object.fromEntries(slots.map((s) => [s._id.toString(), s]));
  const classMap = Object.fromEntries(classDocs.map((c) => [c._id.toString(), c]));
  const studentMap = Object.fromEntries(students.map((s) => [s._id.toString(), s.name]));
  const now = new Date();

  // Recordings are keyed by room, not by booking, so one query covers
  // every card on the page.
  // Only rooms from a booking that was actually paid for: a free pending
  // booking must not reveal that a class has recordings.
  const recordedRooms = await channelsWithRecordings(
    bookings
      .filter((b) => b.status === "confirmed" || b.status === "completed")
      .map((b) => b.meetingRoomName),
    now
  );

  const tDashboard = await getTranslations("dashboard");
  const waiting = await countTeacherTodo(session.user.id);
  const todo: TodoItem[] = [];
  if (waiting.examsToMark > 0) {
    todo.push({ text: tDashboard("todo_exams_to_mark", { n: waiting.examsToMark }), href: "/dashboard/teacher/exams" });
  }
  if (waiting.assignmentsToGrade > 0) {
    todo.push({
      text: tDashboard("todo_assignments_to_grade", { n: waiting.assignmentsToGrade }),
      href: "/dashboard/teacher/assignments",
    });
  }

  const statusLabel = (s: string) => {
    if (s === "confirmed") return t("status_confirmed");
    if (s === "cancelled") return t("status_cancelled");
    return t("status_pending");
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <h1 className="text-2xl font-bold">{t("overview_title", { name: session.user.name ?? "" })}</h1>

      <TodoList title={tDashboard("todo_title")} openLabel={tDashboard("todo_open")} items={todo} />

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex-row items-center gap-3 pb-2">
            <div className="p-2 rounded-lg bg-primary/10"><CalendarDays className="h-4 w-4 text-primary" /></div>
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("upcoming")}</CardTitle>
          </CardHeader>
          <CardContent><p className="text-3xl font-bold">{bookings.length}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center gap-3 pb-2">
            <div className="p-2 rounded-lg bg-[#7a2e3f]/10"><Star className="h-4 w-4 text-[#7a2e3f]" /></div>
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("rating")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{profile?.rating?.toFixed(1) ?? "—"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center gap-3 pb-2">
            <div className="p-2 rounded-lg bg-[#7a2e3f]/10"><Star className="h-4 w-4 text-[#7a2e3f]" /></div>
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("hourly_rate")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-[#7a2e3f]">${profile?.hourlyRate ?? 0}/hr</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center gap-3 pb-2">
            <div className="p-2 rounded-lg bg-[#7a2e3f]/10"><Wallet className="h-4 w-4 text-[#7a2e3f]" /></div>
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("earnings_held")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-[#7a2e3f]"><Price pounds={earnings} /></p>
          </CardContent>
        </Card>
      </div>

      {/* Profile preview */}
      {profile && (
        <div>
          <h2 className="text-lg font-semibold mb-3">{t("public_profile")}</h2>
          <TeacherProfileCard
            name={session.user.name ?? ""}
            avatar={session.user.image ?? ""}
            profile={{
              subjects: profile.subjects,
              experienceYears: profile.experienceYears,
              qualifications: profile.qualifications,
              certifications: profile.certifications,
              bio: profile.bio,
              languages: profile.languages,
              hourlyRate: profile.hourlyRate,
              rating: profile.rating,
              totalReviews: profile.totalReviews,
              credentialImage: profile.credentialImage,
            }}
          />
        </div>
      )}

      {/* Recent bookings */}
      <div>
        <h2 className="text-lg font-semibold mb-3">{t("recent_bookings")}</h2>
        {bookings.length === 0 ? (
          <Card><CardContent className="py-8 text-center text-muted-foreground">{t("no_bookings")}</CardContent></Card>
        ) : (
          <div className="space-y-2">
            {bookings.map((b) => {
              const slot = b.slotId ? slotMap[b.slotId.toString()] : null;
              const cls = b.classId ? classMap[b.classId.toString()] : null;
              const { sessionTime, canJoin } = sessionJoinInfo(slot, cls, now);

              return (
                <Card key={b._id.toString()}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3 px-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{studentMap[b.studentId.toString()] ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">
                          {cls ? cls.title : t("one_on_one")}
                          {" · "}
                          {sessionTime ? <LocalDate iso={sessionTime} /> : format(new Date(b.createdAt), "PPP")}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={b.status === "confirmed" ? "default" : "secondary"}>{statusLabel(b.status)}</Badge>
                      {b.status === "confirmed" && (
                        canJoin ? (
                          <Button size="sm" asChild>
                            <Link href={`/session/${b._id}`}>
                              <Video className="h-3.5 w-3.5 me-1.5" />{t("join")}
                            </Link>
                          </Button>
                        ) : (
                          <Button size="sm" disabled>
                            <Video className="h-3.5 w-3.5 me-1.5" />{t("join")}
                          </Button>
                        )
                      )}
                      {recordedRooms.has(b.meetingRoomName) && (
                        <RecordingsLink bookingId={b._id.toString()} label={tSession("view_recordings")} />
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
