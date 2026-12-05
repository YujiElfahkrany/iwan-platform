import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { isR2Configured, presignPutObject } from "@/lib/r2";
import { AID_LINK_TTL_S, aidDocKey, validateUploadRequest } from "@/lib/financialAid";
import { FinancialAidApplication } from "@/models/FinancialAidApplication";

/**
 * A student attaching a document to their aid application: answers with a
 * link to upload that one file straight to storage, and the key to send back
 * with the application. Nothing is uploaded while an application is open.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (session.user.role !== "student") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (!isR2Configured()) return NextResponse.json({ error: "Document upload is not configured" }, { status: 503 });

    const facts = validateUploadRequest(await req.json().catch(() => null));
    if (!facts.ok) return NextResponse.json({ error: facts.error }, { status: 400 });

    await connectDB();
    if (await FinancialAidApplication.exists({ studentId: session.user.id, status: "pending" })) {
      return NextResponse.json({ error: "Your application is already being reviewed" }, { status: 409 });
    }

    const key = aidDocKey(session.user.id, randomUUID(), facts.value.contentType);
    const url = await presignPutObject(key, facts.value.contentType, facts.value.size, AID_LINK_TTL_S);
    return NextResponse.json({ key, url });
  } catch (err) {
    console.error("financial-aid upload-url:", err);
    return NextResponse.json({ error: "Could not prepare the upload" }, { status: 500 });
  }
}
