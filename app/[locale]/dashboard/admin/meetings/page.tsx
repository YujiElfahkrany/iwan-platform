import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Booking, type IBooking } from "@/models/Booking";
import { Class } from "@/models/Class";
import { Slot } from "@/models/Slot";
import { User } from "@/models/User";
import { groupBookingsByRoom } from "@/lib/adminMeetings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { LocalDate } from "@/components/LocalDate";
import { Video } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

/** Newest bookings first; more rooms than this are not worth one page. */
const MAX_BOOKINGS = 500;

export default async function AdminMeetingsPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") return null;

  const [t, locale] = await Promise.all([getTranslations("admin"), getLocale()]);

  await connectDB();
  const bookings = await Booking.find({ status: "confirmed" })
    .sort({ createdAt: -1 })
    .limit(MAX_BOOKINGS)
    .lean<IBooking[]>();
  const rooms = groupBookingsByRoom(bookings);

  const ids = (pick: (b: IBooking) => { toString(): string } | undefined) => [
    ...new Set(rooms.map((r) => pick(r.booking)?.toString()).filter((id): id is string => Boolean(id))),
  ];
  const [users, classes, slots] = await Promise.all([
    User.find({ _id: { $in: [...ids((b) => b.teacherId), ...ids((b) => b.studentId)] } }).select("name").lean(),
    Class.find({ _id: { $in: ids((b) => b.classId) } }).select("title startTime").lean(),
    Slot.find({ _id: { $in: ids((b) => b.slotId) } }).select("startTime").lean(),
  ]);
  const nameOf = new Map(users.map((u) => [u._id.toString(), u.name as string]));
  const classOf = new Map(classes.map((c) => [c._id.toString(), c]));
  const slotOf = new Map(slots.map((s) => [s._id.toString(), s]));

  const rows = rooms.map(({ booking, bookings: count }) => {
    const cls = booking.classId ? classOf.get(booking.classId.toString()) : undefined;
    const slot = booking.slotId ? slotOf.get(booking.slotId.toString()) : undefined;
    const start: Date | undefined = cls?.startTime ?? slot?.startTime;
    return {
      bookingId: booking._id.toString(),
      isClass: booking.type === "class",
      teacher: nameOf.get(booking.teacherId.toString()) ?? "—",
      // A class is known by its title, a 1-on-1 lesson by its student.
      title: cls?.title ?? nameOf.get(booking.studentId.toString()) ?? "—",
      students: count,
      start: start ? new Date(start).toISOString() : null,
    };
  });

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("meetings")}</h1>
        <Badge variant="secondary">{t("total", { n: rows.length })}</Badge>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">{t("meetings_hint")}</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="text-start py-2 pe-3 font-medium">{t("teacher_col")}</th>
                  <th className="text-start py-2 pe-3 font-medium">{t("meeting_col")}</th>
                  <th className="text-start py-2 pe-3 font-medium">{t("students_col")}</th>
                  <th className="text-start py-2 pe-3 font-medium">{t("meeting_start_col")}</th>
                  <th className="text-start py-2 font-medium">{t("actions_col")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">{t("no_meetings")}</td></tr>
                ) : rows.map((r) => (
                  <tr key={r.bookingId} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-3 pe-3 font-medium">{r.teacher}</td>
                    <td className="py-3 pe-3">
                      <Badge variant="outline" className="text-xs me-2">
                        {r.isClass ? t("meeting_class") : t("meeting_1on1")}
                      </Badge>
                      {r.title}
                    </td>
                    <td className="py-3 pe-3">{r.students}</td>
                    <td className="py-3 pe-3 text-muted-foreground whitespace-nowrap">
                      {r.start ? <LocalDate iso={r.start} locale={locale} /> : "—"}
                    </td>
                    <td className="py-3">
                      <Button size="sm" asChild>
                        <Link href={`/session/${r.bookingId}`}>
                          <Video className="h-3.5 w-3.5 me-1.5" />{t("join_meeting")}
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
