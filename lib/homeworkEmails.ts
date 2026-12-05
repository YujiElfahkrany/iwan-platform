// Emails around homework: "you have homework" to each student, and the short
// "(after session N)" note the hand-in and marking emails add for curriculum
// work. Text only; sending is the caller's job.
import { escapeHtml, multilingualEmail } from "@/lib/email";
import { formatSessionDate, PLATFORM_TIMEZONE } from "@/lib/datetime";

/** Tells an enrolled student that homework is set and until when, with a link to hand it in. */
export function homeworkAssignedEmail(facts: {
  studentName: string;
  homeworkTitle: string;
  classTitle: string;
  instructions: string;
  maxMarks: number;
  deadline: Date;
  appUrl: string;
}): { subject: string; html: string } {
  const name = escapeHtml(facts.studentName);
  const title = escapeHtml(facts.homeworkTitle);
  const cls = escapeHtml(facts.classTitle);
  // Line breaks the teacher typed survive; everything else is plain text.
  const instructions = facts.instructions ? `<p>${escapeHtml(facts.instructions).replace(/\n/g, "<br>")}</p>` : "";
  // Recipients have no stored timezone, so the deadline is given in the
  // platform's and labelled as such.
  const due = (locale: string) => escapeHtml(formatSessionDate(facts.deadline, locale, PLATFORM_TIMEZONE));
  const link = (locale: string) => `${facts.appUrl}/${locale}/dashboard/student/progress#homework`;

  return multilingualEmail({
    suffix: facts.homeworkTitle,
    ar: {
      subject: "واجب جديد",
      body: `
        <h2>واجب جديد</h2>
        <p>مرحباً ${name}،</p>
        <p>أضاف معلمك الواجب «${title}» في فصل «${cls}» (الدرجة القصوى ${facts.maxMarks}).</p>
        ${instructions}
        <p>آخر موعد للتسليم: <strong>${due("ar")}</strong> (بتوقيت القاهرة).</p>
        <p><a href="${link("ar")}">ارفع واجبك</a></p>
      `,
    },
    en: {
      subject: "New homework",
      body: `
        <h2>New homework</h2>
        <p>Hi ${name},</p>
        <p>Your teacher set the homework "${title}" in the class "${cls}" (out of ${facts.maxMarks} marks).</p>
        ${instructions}
        <p>Hand it in before: <strong>${due("en")}</strong> (Cairo time).</p>
        <p><a href="${link("en")}">Upload your homework</a></p>
      `,
    },
    ru: {
      subject: "Новое домашнее задание",
      body: `
        <h2>Новое домашнее задание</h2>
        <p>Здравствуйте, ${name}!</p>
        <p>Преподаватель задал «${title}» в группе «${cls}» (максимум ${facts.maxMarks} баллов).</p>
        ${instructions}
        <p>Сдать до: <strong>${due("ru")}</strong> (по времени Каира).</p>
        <p><a href="${link("ru")}">Загрузить работу</a></p>
      `,
    },
  });
}

/**
 * The " (after session N)" note for curriculum work, per language, or empty
 * strings for set homework, which belongs to no planned session.
 */
export function afterSessionNote(sessionNumber: number | undefined): { ar: string; en: string; ru: string } {
  if (sessionNumber === undefined) return { ar: "", en: "", ru: "" };
  return {
    ar: ` (بعد الجلسة ${sessionNumber})`,
    en: ` (after session ${sessionNumber})`,
    ru: ` (после занятия ${sessionNumber})`,
  };
}
