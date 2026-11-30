import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Class } from "@/models/Class";
import { Exam, type IExam } from "@/models/Exam";
import { ExamSubmission, type IExamSubmission } from "@/models/ExamSubmission";
import { User } from "@/models/User";
import { examTotal, isExamOpen } from "@/lib/exams";
import { questionsForStudent, toExamQuestion } from "@/lib/examResponse";

type Params = Promise<{ id: string }>;

function sheet(submission: IExamSubmission) {
  return {
    id: submission._id.toString(),
    answers: submission.answers,
    score: submission.score,
    needsReview: submission.needsReview,
    submittedAt: submission.createdAt.toISOString(),
  };
}

/**
 * One exam. Its teacher gets the questions with the right answers and every
 * sheet handed in; an enrolled student gets the questions (right answers only
 * after the deadline) and their own sheet.
 */
export async function GET(_req: NextRequest, { params }: { params: Params }) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
    const open = isExamOpen(exam.deadline, new Date());
    const base = {
      id: exam._id.toString(),
      title: exam.title,
      classTitle: cls?.title ?? "",
      deadline: exam.deadline.toISOString(),
      open,
      total: examTotal(exam.questions),
    };

    if (exam.teacherId.toString() === userId) {
      const submissions = await ExamSubmission.find({ examId: exam._id }).sort({ createdAt: 1 }).lean<IExamSubmission[]>();
      const students = await User.find({ _id: { $in: submissions.map((s) => s.studentId) } }, { name: 1 }).lean<
        { _id: mongoose.Types.ObjectId; name: string }[]
      >();
      const nameById = new Map(students.map((student) => [student._id.toString(), student.name]));
      return NextResponse.json({
        ...base,
        questions: exam.questions.map(toExamQuestion),
        submissions: submissions.map((s) => ({ ...sheet(s), studentName: nameById.get(s.studentId.toString()) ?? "" })),
      });
    }

    const isEnrolled = cls?.enrolledStudents.some((studentId) => studentId.toString() === userId) ?? false;
    if (!isEnrolled) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const mine = await ExamSubmission.findOne({ examId: exam._id, studentId: userId }).lean<IExamSubmission | null>();
    return NextResponse.json({
      ...base,
      questions: questionsForStudent(exam.questions, open),
      submission: mine ? sheet(mine) : null,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/** The teacher who set an exam removes it, with every sheet handed in for it. */
export async function DELETE(_req: NextRequest, { params }: { params: Params }) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

    await connectDB();
    const exam = await Exam.findById(id, { teacherId: 1 }).lean<Pick<IExam, "_id" | "teacherId"> | null>();
    if (!exam) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (exam.teacherId.toString() !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await ExamSubmission.deleteMany({ examId: exam._id });
    await Exam.deleteOne({ _id: exam._id });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
