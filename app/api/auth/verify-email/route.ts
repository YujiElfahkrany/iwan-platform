import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";
import { sendEmail, escapeHtml } from "@/lib/email";
import { checkCode } from "@/lib/emailVerification";

const ADMIN_NOTIFICATION_EMAIL = "vizwrks@gmail.com";

/**
 * A new account types back the code it was emailed. On success the address
 * counts as proven and the admin is told there is an account to review.
 */
export async function POST(req: NextRequest) {
  try {
    const { email, code } = await req.json();
    if (typeof email !== "string" || typeof code !== "string" || !email || !code) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    await connectDB();
    const user = await User.findOne({ email: email.toLowerCase() });
    // An unknown address and an already verified one answer like a wrong code:
    // this route must not tell a stranger which addresses have accounts.
    if (!user || user.emailVerified !== false) {
      return NextResponse.json({ error: "wrong" }, { status: 400 });
    }

    const result = checkCode(
      { hash: user.verifyCodeHash, expiry: user.verifyCodeExpiry, attempts: user.verifyAttempts },
      code,
      new Date()
    );
    if (result === "wrong") {
      await User.updateOne({ _id: user._id }, { $inc: { verifyAttempts: 1 } });
      return NextResponse.json({ error: "wrong" }, { status: 400 });
    }
    if (result !== "ok") {
      return NextResponse.json({ error: result }, { status: result === "locked" ? 429 : 400 });
    }

    await User.updateOne(
      { _id: user._id },
      {
        $set: { emailVerified: true },
        $unset: { verifyCodeHash: 1, verifyCodeExpiry: 1, verifyCodeSentAt: 1, verifyAttempts: 1 },
      }
    );

    try {
      await sendEmail({
        to: ADMIN_NOTIFICATION_EMAIL,
        subject: `New ${user.role} registration awaiting approval — ${user.name}`,
        html: `
          <p>A new ${escapeHtml(user.role)} has registered on Iwan Academy, confirmed their email and is awaiting approval:</p>
          <ul>
            <li><strong>Name:</strong> ${escapeHtml(user.name)}</li>
            <li><strong>Email:</strong> ${escapeHtml(user.email)}</li>
            <li><strong>Role:</strong> ${escapeHtml(user.role)}</li>
          </ul>
          <p>Review and approve or reject this account from the admin dashboard.</p>
        `,
      });
    } catch (emailErr) {
      console.error("Failed to send admin notification email:", emailErr);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
