import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";
import { Class } from "@/models/Class";
import { User } from "@/models/User";
import { sendEmail, escapeHtml, multilingualEmail } from "@/lib/email";
import { formatSessionDate, PLATFORM_TIMEZONE } from "@/lib/datetime";
import { classSessionOnDay } from "@/lib/schedule";
import { readLimits } from "@/lib/limits/readers";
import { runLimitCheck } from "@/lib/limits/alerts";

// Vercel Cron: runs daily at 08:00 UTC
export async function GET(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();

  // Remind every participant (enrolled students + the teacher) who has a
  // class session tomorrow.
  const tomorrowRef = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const classes = await Class.find({ status: { $in: ["open", "full"] } }).lean();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;

  let classEmails = 0;
  for (const cls of classes) {
    const sessionTime = classSessionOnDay(cls, tomorrowRef);
    if (!sessionTime) continue;

    const participants = await User.find(
      { _id: { $in: [...cls.enrolledStudents, cls.teacherId] } },
      { email: 1, name: 1, role: 1 }
    ).lean();
    if (participants.length === 0) continue;

    const safeTitle = escapeHtml(cls.title);
    const safeSubject = escapeHtml(cls.subject);
    const timeAr = formatSessionDate(sessionTime, "ar", PLATFORM_TIMEZONE);
    const timeEn = formatSessionDate(sessionTime, "en", PLATFORM_TIMEZONE);
    const timeRu = formatSessionDate(sessionTime, "ru", PLATFORM_TIMEZONE);

    const results = await Promise.allSettled(
      participants.map((p) => {
        const dashboardPath = p.role === "teacher" ? "dashboard/teacher" : "dashboard/student";
        const safeName = escapeHtml(p.name);
        return sendEmail({
          to: p.email,
          ...multilingualEmail({
            suffix: cls.title,
            ar: {
              subject: "تذكير بفصل الغد",
              body: `
              <h2>تذكير: فصلك غداً</h2>
              <p>مرحباً ${safeName}،</p>
              <p>فصل «${safeTitle}» (${safeSubject}) سيُعقد غداً في <strong>${timeAr}</strong>.</p>
              <p><a href="${appUrl}/ar/${dashboardPath}">افتح لوحة التحكم للانضمام</a></p>
            `,
            },
            en: {
              subject: "Class tomorrow",
              body: `
              <h2>Reminder: your class meets tomorrow</h2>
              <p>Hi ${safeName},</p>
              <p>The class "${safeTitle}" (${safeSubject}) meets tomorrow at <strong>${timeEn}</strong>.</p>
              <p><a href="${appUrl}/en/${dashboardPath}">Open your dashboard to join</a></p>
            `,
            },
            ru: {
              subject: "Занятие завтра",
              body: `
              <h2>Напоминание: ваше занятие состоится завтра</h2>
              <p>Здравствуйте, ${safeName}!</p>
              <p>Занятие «${safeTitle}» (${safeSubject}) состоится завтра в <strong>${timeRu}</strong>.</p>
              <p><a href="${appUrl}/ru/${dashboardPath}">Откройте панель управления, чтобы присоединиться</a></p>
            `,
            },
          }),
        });
      })
    );
    for (const r of results) {
      if (r.status === "rejected") console.error("Failed to send class day reminder:", r.reason);
      else classEmails++;
    }
  }

  const limits = await checkLimits(appUrl);
  return NextResponse.json({ class_reminder_emails: classEmails, limits });
}

/**
 * Warns the admin about free-tier limits near their cap. Runs after the
 * reminders and reports its own failure, so neither can stop the other. The
 * warning goes to the platform's own mailbox, the one the admin reads.
 */
async function checkLimits(appUrl: string): Promise<{ reported: string[] } | { error: string }> {
  try {
    const adminEmail = process.env.GMAIL_USER;
    if (!adminEmail) throw new Error("GMAIL_USER is not set, so there is no admin mailbox to warn");
    return await runLimitCheck(new Date(), { read: readLimits, send: sendEmail, adminEmail, appUrl });
  } catch (err) {
    console.error("limits check failed:", err);
    return { error: err instanceof Error ? err.message : String(err) };
  }
}
