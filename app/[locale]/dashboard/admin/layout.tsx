import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { DashboardSidebar } from "@/components/layout/DashboardSidebar";
import { connectDB } from "@/lib/mongodb";
import { TopUpRequest } from "@/models/TopUpRequest";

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

  // Shown as a count on the menu's top-up link, so waiting requests are
  // visible from every admin page and not only on the top-up page itself.
  await connectDB();
  const pendingTopUps = await TopUpRequest.countDocuments({ status: "pending" });

  return (
    <div className="flex min-h-screen bg-site-3">
      <DashboardSidebar role="admin" userName="Admin" pendingTopUps={pendingTopUps} />
      <main className="flex-1 bg-[#f5f1e8]/80 p-6 pt-16 md:pt-6 overflow-auto">{children}</main>
    </div>
  );
}
