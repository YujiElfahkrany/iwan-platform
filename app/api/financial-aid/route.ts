import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { isR2Configured, objectHead } from "@/lib/r2";
import { validateAidApplication } from "@/lib/financialAid";
import { FinancialAidApplication } from "@/models/FinancialAidApplication";

/** What a student sees of their own applications: the decisions, not the papers. */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (session.user.role !== "student") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    await connectDB();
    const rows = await FinancialAidApplication.find({ studentId: session.user.id })
      .sort({ createdAt: -1 })
      .select("status requestedAmount creditAmount decisionNote decidedAt createdAt")
      .lean();
    return NextResponse.json(
      rows.map((r) => ({
        id: r._id.toString(),
        status: r.status,
        requestedAmount: r.requestedAmount,
        creditAmount: r.creditAmount ?? null,
        decisionNote: r.decisionNote ?? "",
        decidedAt: r.decidedAt ?? null,
        createdAt: r.createdAt,
      }))
    );
  } catch (err) {
    console.error("financial-aid GET:", err);
    return NextResponse.json({ error: "Could not load your applications" }, { status: 500 });
  }
}

/**
 * Sends an application. Every attached document must already be in storage,
 * in the student's own folder, with the type and size the student claimed.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (session.user.role !== "student") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (!isR2Configured()) return NextResponse.json({ error: "Document upload is not configured" }, { status: 503 });

    const result = validateAidApplication(await req.json().catch(() => null), session.user.id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

    for (const doc of result.value.documents) {
      const stored = await objectHead(doc.key);
      if (!stored || stored.size !== doc.size || stored.contentType !== doc.contentType) {
        return NextResponse.json({ error: `"${doc.name}" did not finish uploading; attach it again` }, { status: 400 });
      }
    }

    await connectDB();
    try {
      const created = await FinancialAidApplication.create({ ...result.value, studentId: session.user.id });
      return NextResponse.json({ id: created._id.toString() }, { status: 201 });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        return NextResponse.json({ error: "Your application is already being reviewed" }, { status: 409 });
      }
      throw err;
    }
  } catch (err) {
    console.error("financial-aid POST:", err);
    return NextResponse.json({ error: "Could not send the application" }, { status: 500 });
  }
}
