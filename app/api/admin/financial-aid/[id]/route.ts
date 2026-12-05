import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { sendEmail } from "@/lib/email";
import { presignDownloadObject } from "@/lib/r2";
import { refundStudent } from "@/lib/wallet";
import { AID_CONTENT_TYPES, AID_LINK_TTL_S, validateAidDecision } from "@/lib/financialAid";
import { aidDecisionEmail } from "@/lib/financialAidEmail";
import { FinancialAidApplication, type IFinancialAidApplication } from "@/models/FinancialAidApplication";
import { User } from "@/models/User";

type Params = { params: Promise<{ id: string }> };

async function adminOnly() {
  const session = await auth();
  return session?.user?.role === "admin" ? session : null;
}

/**
 * One application for the admin, with short-lived download links to its
 * documents. The links are made only here, when the admin opens it.
 */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    if (!(await adminOnly())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

    await connectDB();
    type Student = { _id: mongoose.Types.ObjectId; name: string; email: string; balance: number };
    const app = await FinancialAidApplication.findById(id)
      .populate("studentId", "name email balance")
      .lean<Omit<IFinancialAidApplication, "studentId"> & { studentId: Student | null }>();
    if (!app) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const student = app.studentId;
    if (!student) return NextResponse.json({ error: "The student's account no longer exists" }, { status: 404 });
    const documents = await Promise.all(
      app.documents.map(async (doc, i) => ({
        kind: doc.kind,
        name: doc.name,
        size: doc.size,
        // A plain ASCII name for the download header; the student's own file
        // name is shown on the page instead.
        url: await presignDownloadObject(doc.key, AID_LINK_TTL_S, `${doc.kind}-${i + 1}.${AID_CONTENT_TYPES[doc.contentType]}`),
      }))
    );
    return NextResponse.json({
      _id: app._id.toString(),
      status: app.status,
      country: app.country,
      city: app.city,
      educationLevel: app.educationLevel,
      institution: app.institution,
      previousStudy: app.previousStudy,
      goals: app.goals,
      weeklyHours: app.weeklyHours,
      employmentStatus: app.employmentStatus,
      householdSize: app.householdSize,
      monthlyIncome: app.monthlyIncome,
      incomeCurrency: app.incomeCurrency,
      requestedAmount: app.requestedAmount,
      isMinor: app.isMinor,
      creditAmount: app.creditAmount,
      decisionNote: app.decisionNote,
      student: { id: student._id.toString(), name: student.name, email: student.email, balance: student.balance },
      documents,
    });
  } catch (err) {
    console.error("admin financial-aid GET:", err);
    return NextResponse.json({ error: "Could not load the application" }, { status: 500 });
  }
}

/**
 * The admin's decision. The application is claimed by flipping it out of
 * "pending" first, so two admins cannot both credit it; if the credit then
 * fails, the claim is undone and the admin can try again.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const session = await adminOnly();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const decision = validateAidDecision(await req.json().catch(() => null));
    if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: 400 });
    const d = decision.value;

    await connectDB();
    const claimed = await FinancialAidApplication.findOneAndUpdate(
      { _id: id, status: "pending" },
      {
        $set: {
          status: d.action === "approve" ? "approved" : "rejected",
          creditAmount: d.action === "approve" ? d.creditAmount : undefined,
          decisionNote: d.note,
          decidedAt: new Date(),
          decidedBy: session.user.id,
        },
      },
      { returnDocument: "after" }
    ).lean<IFinancialAidApplication | null>();
    if (!claimed) return NextResponse.json({ error: "Application not found or already decided" }, { status: 409 });

    if (d.action === "approve") {
      try {
        await refundStudent(claimed.studentId, d.creditAmount);
      } catch (err) {
        await FinancialAidApplication.updateOne(
          { _id: id },
          { $set: { status: "pending" }, $unset: { creditAmount: 1, decisionNote: 1, decidedAt: 1, decidedBy: 1 } }
        );
        throw err;
      }
    }

    const student = await User.findById(claimed.studentId).select("name email").lean<{ name: string; email: string } | null>();
    let emailed = false;
    if (student) {
      try {
        const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
        await sendEmail({ to: student.email, ...aidDecisionEmail({ studentName: student.name, decision: d, appUrl }) });
        emailed = true;
      } catch (err) {
        // The decision stands; the admin is told the student was not emailed.
        console.error("financial-aid decision email failed:", err);
      }
    }
    return NextResponse.json({ ok: true, emailed });
  } catch (err) {
    console.error("admin financial-aid PATCH:", err);
    return NextResponse.json({ error: "Could not save the decision" }, { status: 500 });
  }
}
