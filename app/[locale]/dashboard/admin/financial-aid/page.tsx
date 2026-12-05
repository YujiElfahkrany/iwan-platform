import { getTranslations } from "next-intl/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { FinancialAidApplication } from "@/models/FinancialAidApplication";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { AdminAidList, type AidRow } from "@/components/aid/AdminAidList";

/** How many decided applications are listed under the open ones. */
const RECENT_DECIDED = 50;

export default async function AdminFinancialAidPage() {
  const session = await auth();
  if (session?.user?.role !== "admin") return null;
  const t = await getTranslations("financial_aid");

  await connectDB();
  type Row = { _id: mongoose.Types.ObjectId; status: AidRow["status"]; requestedAmount: number; createdAt: Date; studentId: { name: string; email: string } | null };
  const select = "status requestedAmount createdAt studentId";
  const [pending, decided] = await Promise.all([
    FinancialAidApplication.find({ status: "pending" }).sort({ createdAt: 1 }).select(select).populate("studentId", "name email").lean<Row[]>(),
    FinancialAidApplication.find({ status: { $ne: "pending" } }).sort({ decidedAt: -1 }).limit(RECENT_DECIDED).select(select).populate("studentId", "name email").lean<Row[]>(),
  ]);
  const rows: AidRow[] = [...pending, ...decided].map((r) => ({
    id: r._id.toString(),
    status: r.status,
    requestedAmount: r.requestedAmount,
    createdAt: r.createdAt.toISOString(),
    studentName: r.studentId?.name ?? "—",
    studentEmail: r.studentId?.email ?? "",
  }));

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("admin_title")}</h1>
        <Badge variant="secondary">{t("pending_count", { n: pending.length })}</Badge>
      </div>
      <Card><CardContent className="pt-6"><AdminAidList rows={rows} /></CardContent></Card>
    </div>
  );
}
