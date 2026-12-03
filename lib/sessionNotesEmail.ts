// Tells the teacher of a lesson that its session notes are ready to review,
// with a link to the card on their dashboard that opens them. Students hear
// about the notes once the teacher approves them.
import { escapeHtml, multilingualEmail, type EmailAttachment } from "@/lib/email";
import type { SessionNote } from "@/lib/sessionNotes";
import { buildNotesPdf, notesPdfFileName } from "@/lib/notesPdf";
import type { ApprovedLesson } from "@/lib/noteApproval";
import { notesPagePath, type NotesSource } from "@/lib/notesLink";
import { SessionPresence } from "@/models/SessionPresence";
import { Class } from "@/models/Class";
import { User } from "@/models/User";

export interface NotesReadyEmailInput {
  appUrl: string;
  name: string;
  role: "teacher" | "student";
  source: NotesSource;
  /** The class title; absent for a 1-on-1 lesson. */
  classTitle?: string;
  /** The session's day, YYYY-MM-DD. */
  dateKey: string;
}

/** Subject and body of the notes-ready email for one recipient, in all three languages. */
export function buildNotesReadyEmail(input: NotesReadyEmailInput): { subject: string; html: string } {
  const path = notesPagePath(input.role, input.source);
  const link = (locale: string, text: string) => `<p><a href="${input.appUrl}/${locale}${path}">${text}</a></p>`;
  const name = escapeHtml(input.name);
  const lesson = input.classTitle ? escapeHtml(input.classTitle) : null;
  const day = escapeHtml(input.dateKey);

  return multilingualEmail({
    suffix: input.classTitle,
    ar: {
      subject: "ملاحظات الحصة جاهزة للمراجعة",
      body: `
        <p>مرحباً ${name}،</p>
        <p>ملاحظات ${lesson ? `حصة «${lesson}»` : "درسك الفردي"} بتاريخ ${day} جاهزة لمراجعتك على لوحة التحكم.</p>
        ${link("ar", "راجع الملاحظات")}
      `,
    },
    en: {
      subject: "Session notes ready for your review",
      body: `
        <p>Hi ${name},</p>
        <p>The notes for ${lesson ? `the class "${lesson}"` : "your 1-on-1 lesson"} on ${day} are ready for your review on your dashboard.</p>
        ${link("en", "Review the notes")}
      `,
    },
    ru: {
      subject: "Заметки к занятию ждут проверки",
      body: `
        <p>Здравствуйте, ${name}!</p>
        <p>Заметки ${lesson ? `к занятию «${lesson}»` : "к вашему индивидуальному уроку"} за ${day} готовы к проверке в личном кабинете.</p>
        ${link("ru", "Проверить заметки")}
      `,
    },
  });
}

interface NotedSession {
  channel: string;
  dateKey: string;
}

/**
 * Emails the teacher the session log has for this lesson and day. Returns how
 * many emails went out (0 when the teacher never joined, e.g. a lesson from
 * before the log existed).
 */
export async function emailNotesReady(
  session: NotedSession,
  appUrl: string,
  send: (mail: { to: string; subject: string; html: string }) => Promise<void>,
): Promise<number> {
  const people = await SessionPresence.find({ channel: session.channel, dateKey: session.dateKey, role: "teacher" })
    .select("userId role type classId bookingId")
    .lean<{ userId: unknown; role: "teacher" | "student"; type: "1on1" | "class"; classId?: unknown; bookingId: unknown }[]>();
  if (people.length === 0) return 0;

  const first = people[0];
  const source: NotesSource =
    first.type === "class" ? { classId: String(first.classId) } : { bookingId: String(first.bookingId) };
  const cls =
    "classId" in source ? await Class.findById(source.classId).select("title").lean<{ title: string } | null>() : null;
  const users = await User.find({ _id: { $in: people.map((p) => p.userId) } })
    .select("name email")
    .lean<{ _id: unknown; name: string; email: string }[]>();
  const roleOf = new Map(people.map((p) => [String(p.userId), p.role]));

  const results = await Promise.allSettled(
    users.map((user) =>
      send({
        to: user.email,
        ...buildNotesReadyEmail({
          appUrl,
          name: user.name,
          role: roleOf.get(String(user._id))!,
          source,
          classTitle: cls?.title,
          dateKey: session.dateKey,
        }),
      }),
    ),
  );
  for (const r of results) {
    if (r.status === "rejected") console.error("notes email failed", r.reason);
  }
  return results.filter((r) => r.status === "fulfilled").length;
}

/** Notes text as email HTML: escaped, one paragraph per line. */
function notesHtml(text: string): string {
  return text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");
}

/** The email a student gets once the teacher approves a lesson's notes. */
export function buildApprovedNotesEmail(input: {
  appUrl: string;
  name: string;
  source: NotesSource;
  classTitle?: string;
  dateKey: string;
  note: SessionNote;
}): { subject: string; html: string } {
  const path = notesPagePath("student", input.source);
  const link = (locale: string, text: string) => `<p><a href="${input.appUrl}/${locale}${path}">${text}</a></p>`;
  const name = escapeHtml(input.name);
  const lesson = input.classTitle ? escapeHtml(input.classTitle) : null;
  const day = escapeHtml(input.dateKey);

  return multilingualEmail({
    suffix: input.classTitle,
    ar: {
      subject: "ملاحظات الحصة",
      body: `
        <p>مرحباً ${name}،</p>
        <p>هذه ملاحظات ${lesson ? `حصة «${lesson}»` : "درسك الفردي"} بتاريخ ${day}، كما راجعها معلمك. ستجدها أيضاً في الملف المرفق.</p>
        ${notesHtml(input.note.ar)}
        ${link("ar", "افتح الملاحظات على لوحة التحكم")}
      `,
    },
    en: {
      subject: "Your session notes",
      body: `
        <p>Hi ${name},</p>
        <p>Here are the notes for ${lesson ? `the class "${lesson}"` : "your 1-on-1 lesson"} on ${day}, as reviewed by your teacher. They are also in the attached PDF.</p>
        ${notesHtml(input.note.en)}
        ${link("en", "Open the notes on your dashboard")}
      `,
    },
    ru: {
      subject: "Заметки к занятию",
      body: `
        <p>Здравствуйте, ${name}!</p>
        <p>Вот заметки ${lesson ? `к занятию «${lesson}»` : "к вашему индивидуальному уроку"} за ${day}, проверенные преподавателем. Они также во вложенном PDF.</p>
        ${notesHtml(input.note.ru)}
        ${link("ru", "Открыть заметки в личном кабинете")}
      `,
    },
  });
}

/**
 * Sends the approved notes to every student of the lesson, with the PDF. One
 * bad address does not stop the rest; it only fails as a whole when nobody
 * could be reached, so the teacher is told.
 */
export async function emailApprovedNotes(
  lesson: ApprovedLesson,
  appUrl: string,
  send: (mail: { to: string; subject: string; html: string; attachments: EmailAttachment[] }) => Promise<void>,
): Promise<void> {
  if (lesson.students.length === 0) return;
  const pdf = await buildNotesPdf({
    title: lesson.classTitle ?? "Iwan Academy",
    dateKey: lesson.dateKey,
    note: lesson.note,
  });
  const attachments = [{ filename: notesPdfFileName(lesson.dateKey), content: pdf, contentType: "application/pdf" }];
  const results = await Promise.allSettled(
    lesson.students.map((student) =>
      send({
        to: student.email,
        attachments,
        ...buildApprovedNotesEmail({ appUrl, name: student.name, ...lesson }),
      }),
    ),
  );
  const failures = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
  for (const f of failures) console.error("approved notes email failed", f.reason);
  if (failures.length === results.length) throw new Error("approved notes: no student could be emailed");
}
