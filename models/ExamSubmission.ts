import mongoose, { Schema, model, models } from "mongoose";
import type { ExamAnswer } from "@/lib/exams";

export interface IExamSubmission {
  _id: mongoose.Types.ObjectId;
  examId: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  answers: ExamAnswer[];
  /** Marks given so far; final once `needsReview` is false. */
  score: number;
  /** True while a written answer waits for the teacher's mark. */
  needsReview: boolean;
  createdAt: Date;
}

const ExamAnswerSchema = new Schema<ExamAnswer>(
  {
    questionId: { type: String, required: true },
    option: { type: Number },
    value: { type: Boolean },
    text: { type: String },
    marks: { type: Number, default: null },
  },
  { _id: false }
);

const ExamSubmissionSchema = new Schema<IExamSubmission>(
  {
    examId: { type: Schema.Types.ObjectId, ref: "Exam", required: true },
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    answers: { type: [ExamAnswerSchema], required: true },
    score: { type: Number, required: true },
    needsReview: { type: Boolean, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Unique so two quick presses of Submit cannot hand in two sheets.
ExamSubmissionSchema.index({ examId: 1, studentId: 1 }, { unique: true });

if (process.env.NODE_ENV !== "production" && models.ExamSubmission) {
  delete (models as Record<string, unknown>).ExamSubmission;
}
export const ExamSubmission =
  models.ExamSubmission ?? model<IExamSubmission>("ExamSubmission", ExamSubmissionSchema);
