import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";
import { Class } from "@/models/Class";
import { Booking } from "@/models/Booking";
import { TopUpRequest } from "@/models/TopUpRequest";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, GraduationCap, BookOpen, CalendarDays, Wallet } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import { loadPlatformFeeReport } from "@/lib/platformFee";
import { PLATFORM_FEE_SHARE } from "@/lib/pricing";
import { readLimits } from "@/lib/limits/readers";
import { LimitsCard } from "@/components/admin/LimitsCard";

export default async function AdminOverviewPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") return null;

  const t = await getTranslations("admin");

  await connectDB();
  const [students, teachers, classes, bookings, pendingTopUps, fee, limits] = await Promise.all([
    User.countDocuments({ role: "student" }),
    User.countDocuments({ role: "teacher" }),
    Class.countDocuments(),
    Booking.countDocuments({ status: "confirmed" }),
    TopUpRequest.countDocuments({ status: "pending" }),
    loadPlatformFeeReport(),
    readLimits(),
  ]);
  const money = (amount: number) => `${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} LE`;
  const th = "text-start py-2 pe-3 font-medium";
  const td = "py-2 pe-3 whitespace-nowrap";

  const stats = [
    { label: t("students"), value: students, icon: <GraduationCap className="h-5 w-5 text-blue-500" />, href: "/dashboard/admin/students", color: "bg-blue-50 dark:bg-blue-950" },
    { label: t("teachers"), value: teachers, icon: <Users className="h-5 w-5 text-purple-500" />, href: "/dashboard/admin/teachers", color: "bg-purple-50 dark:bg-purple-950" },
    { label: t("classes"), value: classes, icon: <BookOpen className="h-5 w-5 text-amber-500" />, href: "/dashboard/admin/classes", color: "bg-amber-50 dark:bg-amber-950" },
    { label: t("confirmed_bookings"), value: bookings, icon: <CalendarDays className="h-5 w-5 text-[#7a2e3f]" />, href: "/dashboard/admin/students", color: "bg-[#f5f1e8] dark:bg-[#241e1a]/20" },
    { label: t("topup_requests"), value: pendingTopUps, icon: <Wallet className="h-5 w-5 text-red-600" />, href: "/dashboard/admin/topup", color: pendingTopUps > 0 ? "bg-red-50 dark:bg-red-950" : "bg-[#f5f1e8] dark:bg-[#241e1a]/20" },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <h1 className="text-2xl font-bold">{t("dashboard_title")}</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}>
            <Card className={`hover:shadow-md transition-shadow cursor-pointer ${s.color}`}>
              <CardHeader className="flex-row items-center gap-3 pb-2">
                <div className="p-2 rounded-lg bg-card/60 dark:bg-black/20">{s.icon}</div>
                <CardTitle className="text-sm font-medium text-muted-foreground">{s.label}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">{s.value}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex flex-wrap items-baseline justify-between gap-2">
            <span>{t("fee_title", { share: PLATFORM_FEE_SHARE * 100 })}</span>
            <span className="text-2xl font-bold">{money(fee.total)}</span>
          </CardTitle>
          <p className="text-sm text-muted-foreground break-words">{t("fee_hint")}</p>
        </CardHeader>
        <CardContent>
          {fee.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("fee_none")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className={th}>{t("title_col")}</th>
                    <th className={th}>{t("price_col")}</th>
                    <th className={th}>{t("fee_per_session")}</th>
                    <th className={th}>{t("students_col")}</th>
                    <th className={th}>{t("fee_held")}</th>
                    <th className={th}>{t("fee_earned")}</th>
                    <th className={th}>{t("fee_amount")}</th>
                  </tr>
                </thead>
                <tbody>
                  {fee.rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2 pe-3 font-medium max-w-[200px] truncate" dir="auto">{r.title}</td>
                      <td className={td}>{money(r.price)}</td>
                      <td className={td}>{money(r.perSession)}</td>
                      <td className={td}>{r.students}</td>
                      <td className={td}>{r.held} / {r.totalSessions}</td>
                      <td className={td}>{money(r.earned)}</td>
                      <td className={`${td} font-medium`}>{money(r.fee)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <LimitsCard readings={limits} />

      <Card>
        <CardHeader><CardTitle>{t("quick_actions")}</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Link href="/dashboard/admin/students" className="text-sm text-primary hover:underline">{t("manage_students")}</Link>
          <Link href="/dashboard/admin/teachers" className="text-sm text-primary hover:underline">{t("view_teachers")}</Link>
          <Link href="/dashboard/admin/classes" className="text-sm text-primary hover:underline">{t("view_classes")}</Link>
          <Link href="/dashboard/admin/topup" className="text-sm text-primary hover:underline">{t("topup_requests")} ({pendingTopUps})</Link>
        </CardContent>
      </Card>
    </div>
  );
}
