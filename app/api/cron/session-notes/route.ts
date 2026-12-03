import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";
import { generateSessionNotes, isGeminiConfigured } from "@/lib/gemini";
import { sweepSessionNotes } from "@/lib/sessionNotesSweep";
import { emailNotesReady } from "@/lib/sessionNotesEmail";
import { sendEmail } from "@/lib/email";

// Runs periodically: summarizes each lesson transcript (group class or 1-on-1) that has been quiet
// long enough for the session to be over, in all platform languages.
export async function GET(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json({ error: "Gemini is not configured" }, { status: 500 });
  }

  try {
    await connectDB();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
    const result = await sweepSessionNotes(
      {
        generate: generateSessionNotes,
        notify: async (session) => {
          await emailNotesReady(session, appUrl, sendEmail);
        },
      },
      new Date()
    );
    return NextResponse.json(result);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
