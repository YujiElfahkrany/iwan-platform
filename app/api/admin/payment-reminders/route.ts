import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { sendEmail } from "@/lib/email";
import { sendPaymentReminders } from "@/lib/paymentReminder";

/**
 * Emails students with a negative balance how much they owe. Body:
 * `{ userIds: string[] }` for chosen students, or `{}` for every student in
 * debt. Students reminded within the last day are skipped.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const userIds = body?.userIds;
  if (userIds !== undefined && (!Array.isArray(userIds) || userIds.some((id) => typeof id !== "string"))) {
    return NextResponse.json({ error: "userIds must be a list of ids" }, { status: 400 });
  }

  await connectDB();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
  const report = await sendPaymentReminders(userIds ?? null, new Date(), appUrl, sendEmail);
  return NextResponse.json(report);
}
