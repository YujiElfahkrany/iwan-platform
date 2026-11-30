// Turns stored exams into what the API sends. The one place that decides
// whether the right answers leave the server.
import type { ExamQuestion } from "@/lib/exams";
import { withoutAnswerKey } from "@/lib/exams";
import type { IExamQuestion } from "@/models/Exam";

/** A stored question in the shape the rules in lib/exams.ts work with. */
export function toExamQuestion(stored: IExamQuestion): ExamQuestion {
  const question: ExamQuestion = {
    id: stored._id.toString(),
    type: stored.type,
    text: stored.text,
    marks: stored.marks,
  };
  if (stored.type === "choice") {
    question.options = stored.options ?? [];
    question.correctOption = stored.correctOption;
  }
  if (stored.type === "true_false") question.correctAnswer = stored.correctAnswer;
  return question;
}

/**
 * Questions for a student. The right answers are shown only once the deadline
 * has passed: before that a student who handed in early could pass them on to
 * classmates still writing.
 */
export function questionsForStudent(stored: readonly IExamQuestion[], examOpen: boolean): ExamQuestion[] {
  const questions = stored.map(toExamQuestion);
  return examOpen ? questions.map(withoutAnswerKey) : questions;
}
