import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";
import { sendEmail } from "@/lib/email";
import { canResend, issueCode, verificationEmail } from "@/lib/emailVerification";

/** Emails a fresh code to an account that has not proven its address yet. */
export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();
    if (typeof email !== "string" || !email) {
      return NextResponse.json({ error: "Missing email" }, { status: 400 });
    }

    await connectDB();
    const user = await User.findOne({ email: email.toLowerCase() });
    // Always answers the same, so the route does not reveal which addresses
    // have accounts or how often one may be emailed.
    const now = new Date();
    if (user && user.emailVerified === false && canResend(user.verifyCodeSentAt, now)) {
      const { code, fields } = issueCode(now);
      await User.updateOne({ _id: user._id }, { $set: fields });
      try {
        await sendEmail({ to: user.email, ...verificationEmail(user.name, code) });
      } catch (emailErr) {
        console.error("Failed to send verification email:", emailErr);
        return NextResponse.json({ error: "Failed to send email" }, { status: 500 });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
