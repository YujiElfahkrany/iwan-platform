import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Booking } from "@/models/Booking";
import { User } from "@/models/User";
import { Class } from "@/models/Class";
import { sessionJoinInfo } from "@/lib/schedule";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { format } from "date-fns";
import { Video, BookOpen } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LocalDate } from "@/components/LocalDate";

export default async function StudentBookingsPage() {
  const session = await auth();
  if (!session?.user) return null;

  const t = await getTranslations("student_bookings");

  await connectDB();

  const bookings = await Booking.find({ studentId: session.user.id }).sort({ createdAt: -1 }).lean();

  const teacherIds = [...new Set(bookings.map((b) => b.teacherId.toString()))];
  const teachers = await User.find({ _id: { $in: teacherIds } }).lean();
  const teacherMap = Object.fromEntries(teachers.map((tc) => [tc._id.toString(), tc.name]));


  const classIds = bookings.map((b) => b.classId.toString());
  const classDocs = await Class.find({ _id: { $in: classIds } }, { startTime: 1, endTime: 1, daysOfWeek: 1, dayTimes: 1 }).lean();
  const classMap = Object.fromEntries(classDocs.map((c) => [c._id.toString(), c]));

  const now = new Date();

  // Recordings are keyed by room, not by booking, so one query covers
  // every card on the page.

  const statusLabel = (s: string) => {
    if (s === "confirmed") return t("status_confirmed");
    if (s === "pending") return t("status_pending");
    if (s === "cancelled") return t("status_cancelled");
    return t("status_completed");
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      {bookings.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {t("no_bookings")}{" "}
            <Link href="/dashboard/student/classes" className="text-primary hover:underline">{t("browse_classes")}</Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => {
            const cls = classMap[b.classId.toString()];
            const { sessionTime, canJoin: joinable } = sessionJoinInfo(cls, now);
            const canJoin = b.status === "confirmed" && joinable;

            return (
              <Card key={b._id.toString()} className="hover:shadow-sm transition-shadow">
                <CardContent className="space-y-3 py-4 px-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="p-2 rounded-full bg-primary/10">
                        <BookOpen className="h-4 w-4 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm">
                          {t("group_class")} {t("with_teacher", { name: teacherMap[b.teacherId.toString()] ?? "—" })}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {sessionTime ? <LocalDate iso={sessionTime} /> : format(new Date(b.createdAt), "PPP")}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={b.status === "confirmed" ? "default" : b.status === "cancelled" ? "destructive" : "secondary"}>
                        {statusLabel(b.status)}
                      </Badge>
                      {b.status === "confirmed" && (
                        canJoin ? (
                          <Button size="sm" asChild>
                            <Link href={`/session/${b._id}`}>
                              <Video className="h-3.5 w-3.5 me-1.5" />{t("join")}
                            </Link>
                          </Button>
                        ) : (
                          <Button size="sm" disabled className="opacity-50">
                            <Video className="h-3.5 w-3.5 me-1.5" />{t("join")}
                          </Button>
                        )
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
