import mongoose, { Schema, model, models } from "mongoose";
import { QUESTION_TYPES, type QuestionType } from "@/lib/exams";

export interface IExamQuestion {
  _id: mongoose.Types.ObjectId;
  type: QuestionType;
  text: string;
  marks: number;
  options?: string[];
  correctOption?: number;
  correctAnswer?: boolean;
}

export interface IExam {
  _id: mongoose.Types.ObjectId;
  classId: mongoose.Types.ObjectId;
  teacherId: mongoose.Types.ObjectId;
  title: string;
  /** Answers are accepted strictly before this moment. */
  deadline: Date;
  questions: IExamQuestion[];
  createdAt: Date;
}

const ExamQuestionSchema = new Schema<IExamQuestion>({
  type: { type: String, enum: QUESTION_TYPES, required: true },
  text: { type: String, required: true },
  marks: { type: Number, required: true },
  // `undefined` rather than mongoose's default empty list, so a true-or-false
  // or essay question does not carry an options field at all.
  options: { type: [String], default: undefined },
  correctOption: { type: Number },
  correctAnswer: { type: Boolean },
});

const ExamSchema = new Schema<IExam>(
  {
    classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    teacherId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true },
    deadline: { type: Date, required: true },
    questions: { type: [ExamQuestionSchema], required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

ExamSchema.index({ teacherId: 1, deadline: -1 });
ExamSchema.index({ classId: 1, deadline: -1 });

if (process.env.NODE_ENV !== "production" && models.Exam) {
  delete (models as Record<string, unknown>).Exam;
}
export const Exam = models.Exam ?? model<IExam>("Exam", ExamSchema);
