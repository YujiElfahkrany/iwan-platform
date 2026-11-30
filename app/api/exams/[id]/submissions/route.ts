import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Class } from "@/models/Class";
import { Exam, type IExam } from "@/models/Exam";
import { ExamSubmission } from "@/models/ExamSubmission";
import { User } from "@/models/User";
import { sendEmail } from "@/lib/email";
import { examSubmittedEmail } from "@/lib/examEmails";
import { gradeAnswers, isExamOpen } from "@/lib/exams";
import { toExamQuestion } from "@/lib/examResponse";

const DUPLICATE_KEY = 11000;

/**
 * An enrolled student hands in their answers: once, and only before the
 * deadline. Multiple choice and true-or-false are marked on the spot; the
 * teacher is emailed.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "student") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

    await connectDB();
    const exam = await Exam.findById(id).lean<IExam | null>();
    if (!exam) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const cls = await Class.findById(exam.classId, { title: 1, enrolledStudents: 1 }).lean<{
      title: string;
      enrolledStudents: mongoose.Types.ObjectId[];
    } | null>();
    const userId = session.user.id;
    if (!cls?.enrolledStudents.some((studentId) => studentId.toString() === userId)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!isExamOpen(exam.deadline, new Date())) {
      return NextResponse.json({ error: "The deadline has passed" }, { status: 409 });
    }

    const body = await req.json();
    const graded = gradeAnswers(exam.questions.map(toExamQuestion), body?.answers);
    if (!graded.ok) return NextResponse.json({ error: graded.error }, { status: 400 });

    try {
      await ExamSubmission.create({ examId: exam._id, studentId: userId, ...graded.value });
    } catch (err) {
      if ((err as { code?: number }).code === DUPLICATE_KEY) {
        return NextResponse.json({ error: "You already handed this exam in" }, { status: 409 });
      }
      throw err;
    }

    // The sheet is in; a mail failure must not tell the student otherwise.
    try {
      const teacher = await User.findById(exam.teacherId, { name: 1, email: 1 }).lean<{ name: string; email: string } | null>();
      if (teacher) {
        await sendEmail({
          to: teacher.email,
          ...examSubmittedEmail({
            teacherName: teacher.name,
            studentName: session.user.name ?? "",
            examTitle: exam.title,
            classTitle: cls.title,
            needsReview: graded.value.needsReview,
            appUrl: process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin,
          }),
        });
      }
    } catch (err) {
      console.error("Exam submission email failed:", err);
    }

    return NextResponse.json({ score: graded.value.score, needsReview: graded.value.needsReview }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
