// What is waiting for a person, counted for the "to do" strip on their
// dashboard home page.
import { AssignmentSubmission } from "@/models/AssignmentSubmission";
import { Class } from "@/models/Class";
import { Exam } from "@/models/Exam";
import { ExamSubmission } from "@/models/ExamSubmission";

/** Open exams of the student's classes that they have not handed in yet. */
export async function countExamsDue(studentId: string, now: Date): Promise<number> {
  const classIds = await Class.find({ enrolledStudents: studentId }).distinct("_id");
  const openExamIds = await Exam.find({ classId: { $in: classIds }, deadline: { $gt: now } }).distinct("_id");
  if (openExamIds.length === 0) return 0;
  const handedIn = await ExamSubmission.countDocuments({ examId: { $in: openExamIds }, studentId });
  return openExamIds.length - handedIn;
}

export interface TeacherTodo {
  /** Exam sheets with a written answer the teacher has not marked. */
  examsToMark: number;
  /** Assignment files handed in and not yet graded. */
  assignmentsToGrade: number;
}

export async function countTeacherTodo(teacherId: string): Promise<TeacherTodo> {
  const [examIds, classIds] = await Promise.all([
    Exam.find({ teacherId }).distinct("_id"),
    Class.find({ teacherId }).distinct("_id"),
  ]);
  const [examsToMark, assignmentsToGrade] = await Promise.all([
    ExamSubmission.countDocuments({ examId: { $in: examIds }, needsReview: true }),
    AssignmentSubmission.countDocuments({ classId: { $in: classIds }, status: "pending" }),
  ]);
  return { examsToMark, assignmentsToGrade };
}
