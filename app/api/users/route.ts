import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";
import { TeacherProfile } from "@/models/TeacherProfile";
import { StudentProfile } from "@/models/StudentProfile";
import { sendEmail } from "@/lib/email";
import { issueCode, verificationEmail } from "@/lib/emailVerification";

/** The roles a visitor may sign up as. */
const SIGNUP_ROLES = ["student", "teacher"];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, email, password, role, profile, image, phone } = body;
    const gender = body.gender === "male" || body.gender === "female" ? body.gender : undefined;

    if (!name || typeof email !== "string" || !email || typeof password !== "string" || !password || !role) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    if (!SIGNUP_ROLES.includes(role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    await connectDB();

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      if (existing.emailVerified !== false) {
        return NextResponse.json({ error: "Email already registered" }, { status: 409 });
      }
      // Never proven to belong to anyone: a mistyped or squatted signup must not
      // lock the address's real owner out, so the new signup replaces it.
      await Promise.all([
        TeacherProfile.deleteOne({ userId: existing._id }),
        StudentProfile.deleteOne({ userId: existing._id }),
      ]);
      await User.deleteOne({ _id: existing._id });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const { code, fields } = issueCode(new Date());
    const user = await User.create({
      name,
      email,
      passwordHash,
      role,
      status: "pending",
      balance: 0,
      avatar: image,
      phone,
      gender,
      emailVerified: false,
      ...fields,
    });

    if (role === "teacher") {
      await TeacherProfile.create({ userId: user._id, ...profile });
    } else {
      await StudentProfile.create({ userId: user._id, ...profile });
    }

    // The admin hears about the account only once the address is proven (see
    // the verify-email route). If this email fails the person can ask for
    // another code from the page they land on.
    try {
      await sendEmail({ to: user.email, ...verificationEmail(user.name, code) });
    } catch (emailErr) {
      console.error("Failed to send verification email:", emailErr);
    }

    return NextResponse.json({ id: user._id.toString() }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
