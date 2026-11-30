import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Exam, type IExam } from "@/models/Exam";
import { ExamSubmission, type IExamSubmission } from "@/models/ExamSubmission";
import { applyEssayMarks } from "@/lib/exams";
import { toExamQuestion } from "@/lib/examResponse";

/** The exam's teacher marks the written answers of one sheet. Body: `{ marks: { [questionId]: number } }`. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; submissionId: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id, submissionId } = await params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(submissionId)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await connectDB();
    const exam = await Exam.findById(id).lean<IExam | null>();
    if (!exam) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (exam.teacherId.toString() !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const submission = await ExamSubmission.findOne({ _id: submissionId, examId: exam._id }).lean<IExamSubmission | null>();
    if (!submission) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const body = await req.json();
    const marked = applyEssayMarks(exam.questions.map(toExamQuestion), submission.answers, body?.marks);
    if (!marked.ok) return NextResponse.json({ error: marked.error }, { status: 400 });

    await ExamSubmission.updateOne({ _id: submission._id }, { $set: marked.value });
    return NextResponse.json({ score: marked.value.score, needsReview: marked.value.needsReview });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
