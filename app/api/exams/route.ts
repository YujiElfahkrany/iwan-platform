import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Class } from "@/models/Class";
import { Exam, type IExam } from "@/models/Exam";
import { ExamSubmission, type IExamSubmission } from "@/models/ExamSubmission";
import { User } from "@/models/User";
import { sendEmail } from "@/lib/email";
import { examAssignedEmail } from "@/lib/examEmails";
import { examTotal, validateNewExam } from "@/lib/exams";

interface ClassLite {
  _id: mongoose.Types.ObjectId;
  title: string;
  enrolledStudents: mongoose.Types.ObjectId[];
}

/**
 * The exams list. A teacher gets the exams they set, with how many students
 * handed in and how many sheets wait for marks; a student gets the exams of the
 * classes they are enrolled in, with their own result. No questions here.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id: userId, role } = session.user;
    if (role !== "teacher" && role !== "student") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectDB();
    const classFilter = role === "teacher" ? { teacherId: userId } : { enrolledStudents: userId };
    const classes = await Class.find(classFilter, { title: 1, enrolledStudents: 1 }).lean<ClassLite[]>();
    const classById = new Map(classes.map((cls) => [cls._id.toString(), cls]));

    const exams = await Exam.find({ classId: { $in: classes.map((cls) => cls._id) } })
      .sort({ deadline: -1 })
      .lean<IExam[]>();
    const submissionFilter: Record<string, unknown> = { examId: { $in: exams.map((exam) => exam._id) } };
    if (role === "student") submissionFilter.studentId = userId;
    const submissions = await ExamSubmission.find(submissionFilter, { examId: 1, score: 1, needsReview: 1 }).lean<
      Pick<IExamSubmission, "examId" | "score" | "needsReview">[]
    >();

    const byExam = new Map<string, typeof submissions>();
    for (const submission of submissions) {
      const key = submission.examId.toString();
      byExam.set(key, [...(byExam.get(key) ?? []), submission]);
    }

    return NextResponse.json({
      exams: exams.map((exam) => {
        const handedIn = byExam.get(exam._id.toString()) ?? [];
        const cls = classById.get(exam.classId.toString());
        const base = {
          id: exam._id.toString(),
          title: exam.title,
          classTitle: cls?.title ?? "",
          deadline: exam.deadline.toISOString(),
          total: examTotal(exam.questions),
          questionCount: exam.questions.length,
        };
        if (role === "teacher") {
          return {
            ...base,
            studentCount: cls?.enrolledStudents.length ?? 0,
            submittedCount: handedIn.length,
            toReviewCount: handedIn.filter((s) => s.needsReview).length,
          };
        }
        const mine = handedIn[0];
        return { ...base, submission: mine ? { score: mine.score, needsReview: mine.needsReview } : null };
      }),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/** A teacher sets an exam for one of their classes; every enrolled student is emailed. */
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "teacher") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    if (!mongoose.Types.ObjectId.isValid(body?.classId)) {
      return NextResponse.json({ error: "Choose a class" }, { status: 400 });
    }
    const checked = validateNewExam(body, new Date());
    if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 });

    await connectDB();
    const cls = await Class.findById(body.classId, { title: 1, teacherId: 1, enrolledStudents: 1 }).lean<
      (ClassLite & { teacherId: mongoose.Types.ObjectId }) | null
    >();
    if (!cls) return NextResponse.json({ error: "Class not found" }, { status: 404 });
    if (cls.teacherId.toString() !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const exam = await Exam.create({
      classId: cls._id,
      teacherId: session.user.id,
      title: checked.value.title,
      deadline: checked.value.deadline,
      questions: checked.value.questions,
    });

    // The exam exists whether or not the emails go out: a mail failure is
    // logged, and students still find the exam on their dashboard.
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
    const students = await User.find({ _id: { $in: cls.enrolledStudents } }, { name: 1, email: 1 }).lean<
      { name: string; email: string }[]
    >();
    const sent = await Promise.allSettled(
      students.map((student) =>
        sendEmail({
          to: student.email,
          ...examAssignedEmail({
            studentName: student.name,
            examTitle: exam.title,
            classTitle: cls.title,
            deadline: exam.deadline,
            appUrl,
          }),
        })
      )
    );
    for (const result of sent) {
      if (result.status === "rejected") console.error("Exam email failed:", result.reason);
    }

    return NextResponse.json({ id: exam._id.toString() }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
