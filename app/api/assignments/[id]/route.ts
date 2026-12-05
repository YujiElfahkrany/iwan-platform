import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { AssignmentSubmission } from "@/models/AssignmentSubmission";
import { Class } from "@/models/Class";
import { User } from "@/models/User";
import { sendEmail, escapeHtml, multilingualEmail } from "@/lib/email";
import { afterSessionNote } from "@/lib/homeworkEmails";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const { id } = await params;
  const sub = await AssignmentSubmission.findById(id).lean();
  if (!sub) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (session.user.role === "student" && sub.studentId.toString() !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (session.user.role === "teacher") {
    const cls = await Class.findById(sub.classId).lean();
    if (!cls || cls.teacherId.toString() !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  return NextResponse.json({ fileData: sub.fileData, fileName: sub.fileName });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || session.user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const { id } = await params;
  const sub = await AssignmentSubmission.findById(id).lean();
  if (!sub) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const cls = await Class.findById(sub.classId).lean();
  if (!cls || cls.teacherId.toString() !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { status, mark, feedback } = await req.json();

  if (!["approved", "rejected"].includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }
  if (status === "approved" && (mark === undefined || mark < 0 || mark > sub.maxMarks)) {
    return NextResponse.json({ error: `Mark must be 0–${sub.maxMarks}` }, { status: 400 });
  }

  await AssignmentSubmission.findByIdAndUpdate(id, {
    status,
    mark: status === "approved" ? mark : undefined,
    feedback,
  });

  const student = await User.findById(sub.studentId, { email: 1, name: 1 }).lean();
  if (student) {
    const approved = status === "approved";
    const markLineAr = approved ? `<li><strong>الدرجة:</strong> ${mark} من ${sub.maxMarks}</li>` : "";
    const markLineEn = approved ? `<li><strong>Mark:</strong> ${mark} / ${sub.maxMarks}</li>` : "";
    const safeFeedback = feedback ? escapeHtml(String(feedback)) : "";
    const markLineRu = approved ? `<li><strong>Оценка:</strong> ${mark} из ${sub.maxMarks}</li>` : "";
    const feedbackLineAr = safeFeedback ? `<li><strong>ملاحظات المعلم:</strong> ${safeFeedback}</li>` : "";
    const feedbackLineEn = safeFeedback ? `<li><strong>Teacher feedback:</strong> ${safeFeedback}</li>` : "";
    const feedbackLineRu = safeFeedback ? `<li><strong>Комментарий преподавателя:</strong> ${safeFeedback}</li>` : "";
    const safeName = escapeHtml(student.name);
    const safeTitle = escapeHtml(sub.assignmentTitle);
    const safeClassTitle = escapeHtml(cls.title);
    const where = afterSessionNote(sub.sessionNumber);
    try {
      await sendEmail({
        to: student.email,
        ...multilingualEmail({
          suffix: sub.assignmentTitle,
          ar: {
            subject: approved ? "تم قبول واجبك" : "واجبك يحتاج إلى مراجعة",
            body: `
            <h2>${approved ? "تم قبول واجبك" : "لم يتم قبول واجبك"}</h2>
            <p>مرحباً ${safeName}،</p>
            <p>قام معلمك بمراجعة واجبك «${safeTitle}»${where.ar} في فصل «${safeClassTitle}».</p>
            <ul>
              ${markLineAr}
              ${feedbackLineAr}
            </ul>
            <p>${approved ? "أحسنت! واصل العمل الرائع." : "يرجى مراجعة الملاحظات وإعادة تقديم الواجب من لوحة التحكم."}</p>
          `,
          },
          en: {
            subject: approved ? "Assignment Approved" : "Assignment Rejected",
            body: `
            <h2>${approved ? "Your assignment was approved" : "Your assignment was not approved"}</h2>
            <p>Hi ${safeName},</p>
            <p>Your teacher has reviewed your submission "${safeTitle}"${where.en} in the class "${safeClassTitle}".</p>
            <ul>
              ${markLineEn}
              ${feedbackLineEn}
            </ul>
            <p>${approved ? "Well done! Keep up the great work." : "Please review the feedback and resubmit from your dashboard."}</p>
          `,
          },
          ru: {
            subject: approved ? "Задание принято" : "Задание требует доработки",
            body: `
            <h2>${approved ? "Ваше задание принято" : "Ваше задание не принято"}</h2>
            <p>Здравствуйте, ${safeName}!</p>
            <p>Преподаватель проверил вашу работу «${safeTitle}»${where.ru} в классе «${safeClassTitle}».</p>
            <ul>
              ${markLineRu}
              ${feedbackLineRu}
            </ul>
            <p>${approved ? "Отличная работа! Так держать." : "Пожалуйста, ознакомьтесь с комментариями и отправьте работу заново из панели управления."}</p>
          `,
          },
        }),
      });
    } catch (emailErr) {
      console.error("Failed to send assignment review email:", emailErr);
    }
  }

  return NextResponse.json({ ok: true });
}
