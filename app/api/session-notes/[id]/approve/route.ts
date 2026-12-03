import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { generateSessionNotes, isGeminiConfigured } from "@/lib/gemini";
import { sendEmail } from "@/lib/email";
import { approveNotes } from "@/lib/noteApproval";
import { emailApprovedNotes } from "@/lib/sessionNotesEmail";
import { PLATFORM_LOCALES, type PlatformLocale } from "@/lib/captions";

const STATUS = {
  not_found: 404,
  forbidden: 403,
  not_awaiting: 409,
  invalid_text: 400,
  translation_failed: 502,
} as const;

// The teacher approves a lesson's notes as they edited them (in their own
// language); the other languages are translated and the students emailed.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isGeminiConfigured()) {
      return NextResponse.json({ error: "Translation is not configured" }, { status: 500 });
    }

    const { id } = await params;
    const { text, locale } = await req.json();
    if (typeof text !== "string" || !(PLATFORM_LOCALES as readonly string[]).includes(locale)) {
      return NextResponse.json({ error: "invalid_text" }, { status: 400 });
    }

    await connectDB();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
    const result = await approveNotes(
      { noteId: id, teacherId: session.user.id, text, locale: locale as PlatformLocale },
      {
        translate: generateSessionNotes,
        announce: (lesson) => emailApprovedNotes(lesson, appUrl, sendEmail),
      },
      new Date()
    );
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: STATUS[result.error] });
    return NextResponse.json({ emailed: result.emailed });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
