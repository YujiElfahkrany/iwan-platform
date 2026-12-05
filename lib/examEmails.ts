// The two emails around an exam: "you have an exam" to each student and
// "a student handed theirs in" to the teacher. Text only; sending is the
// caller's job.
import { escapeHtml, multilingualEmail } from "@/lib/email";
import { formatSessionDate, PLATFORM_TIMEZONE } from "@/lib/datetime";

interface ExamFacts {
  examTitle: string;
  classTitle: string;
}

/** Tells an enrolled student that an exam is waiting and until when. */
export function examAssignedEmail(
  facts: ExamFacts & { studentName: string; examId: string; deadline: Date; appUrl: string },
): { subject: string; html: string } {
  const name = escapeHtml(facts.studentName);
  const exam = escapeHtml(facts.examTitle);
  const cls = escapeHtml(facts.classTitle);
  // Recipients have no stored timezone, so the deadline is given in the
  // platform's and labelled as such.
  const due = (locale: string) => escapeHtml(formatSessionDate(facts.deadline, locale, PLATFORM_TIMEZONE));
  // Straight to the exam sheet, so the student can start at once.
  const link = (locale: string) => `${facts.appUrl}/${locale}/dashboard/student/exams/${facts.examId}`;

  return multilingualEmail({
    suffix: facts.examTitle,
    ar: {
      subject: "اختبار جديد",
      body: `
        <h2>اختبار جديد</h2>
        <p>مرحباً ${name}،</p>
        <p>أضاف معلمك الاختبار «${exam}» في فصل «${cls}».</p>
        <p>آخر موعد للتسليم: <strong>${due("ar")}</strong> (بتوقيت القاهرة).</p>
        <p><a href="${link("ar")}">افتح الاختبار</a></p>
      `,
    },
    en: {
      subject: "New exam",
      body: `
        <h2>New exam</h2>
        <p>Hi ${name},</p>
        <p>Your teacher set the exam "${exam}" in the class "${cls}".</p>
        <p>Hand it in before: <strong>${due("en")}</strong> (Cairo time).</p>
        <p><a href="${link("en")}">Open the exam</a></p>
      `,
    },
    ru: {
      subject: "Новый тест",
      body: `
        <h2>Новый тест</h2>
        <p>Здравствуйте, ${name}!</p>
        <p>Преподаватель добавил тест «${exam}» в группе «${cls}».</p>
        <p>Сдать до: <strong>${due("ru")}</strong> (по времени Каира).</p>
        <p><a href="${link("ru")}">Открыть тест</a></p>
      `,
    },
  });
}

/** Tells the teacher that a student handed an exam in. */
export function examSubmittedEmail(
  facts: ExamFacts & { teacherName: string; studentName: string; needsReview: boolean; appUrl: string },
): { subject: string; html: string } {
  const teacher = escapeHtml(facts.teacherName);
  const student = escapeHtml(facts.studentName);
  const exam = escapeHtml(facts.examTitle);
  const cls = escapeHtml(facts.classTitle);
  const link = (locale: string) => `${facts.appUrl}/${locale}/dashboard/teacher/exams`;

  return multilingualEmail({
    suffix: facts.examTitle,
    ar: {
      subject: "تسليم اختبار",
      body: `
        <h2>تسليم اختبار</h2>
        <p>مرحباً ${teacher}،</p>
        <p>سلّم الطالب <strong>${student}</strong> الاختبار «${exam}» في فصل «${cls}».</p>
        ${facts.needsReview ? "<p>توجد إجابات مقالية بانتظار تقييمك.</p>" : ""}
        <p><a href="${link("ar")}">عرض التسليمات</a></p>
      `,
    },
    en: {
      subject: "Exam handed in",
      body: `
        <h2>Exam handed in</h2>
        <p>Hi ${teacher},</p>
        <p><strong>${student}</strong> handed in the exam "${exam}" in the class "${cls}".</p>
        ${facts.needsReview ? "<p>It has written answers waiting for your marks.</p>" : ""}
        <p><a href="${link("en")}">See the submissions</a></p>
      `,
    },
    ru: {
      subject: "Тест сдан",
      body: `
        <h2>Тест сдан</h2>
        <p>Здравствуйте, ${teacher}!</p>
        <p><strong>${student}</strong> сдал(а) тест «${exam}» в группе «${cls}».</p>
        ${facts.needsReview ? "<p>В нём есть письменные ответы, которые ждут вашей оценки.</p>" : ""}
        <p><a href="${link("ru")}">Посмотреть сданные работы</a></p>
      `,
    },
  });
}
