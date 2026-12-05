import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { DashboardSidebar } from "@/components/layout/DashboardSidebar";
import { connectDB } from "@/lib/mongodb";
import { TopUpRequest } from "@/models/TopUpRequest";
import { FinancialAidApplication } from "@/models/FinancialAidApplication";

export default async function AdminDashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/${locale}/auth/login`);
  if (session.user.role !== "admin") redirect(`/${locale}/auth/login`);

  // Shown as counts on the menu's top-up and aid links, so waiting requests
  // are visible from every admin page and not only on their own pages.
  await connectDB();
  const [pendingTopUps, pendingAid] = await Promise.all([
    TopUpRequest.countDocuments({ status: "pending" }),
    FinancialAidApplication.countDocuments({ status: "pending" }),
  ]);

  return (
    <div className="flex min-h-screen bg-site-3">
      <DashboardSidebar role="admin" userName="Admin" pendingTopUps={pendingTopUps} pendingAid={pendingAid} />
      <main className="flex-1 bg-[#f5f1e8]/80 p-6 pt-16 md:pt-6 overflow-auto">{children}</main>
    </div>
  );
}
