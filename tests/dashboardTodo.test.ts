import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AssignmentSubmission } from "@/models/AssignmentSubmission";
import { Class } from "@/models/Class";
import { Exam } from "@/models/Exam";
import { ExamSubmission } from "@/models/ExamSubmission";
import { countExamsDue, countTeacherTodo } from "@/lib/dashboardTodo";

let mongod: MongoMemoryServer;
const NOW = new Date("2026-12-01T10:00:00Z");
const AHEAD = new Date("2026-12-08T10:00:00Z");
const PAST = new Date("2026-11-20T10:00:00Z");
const teacherId = new mongoose.Types.ObjectId();
const studentId = new mongoose.Types.ObjectId();

function makeClass(enrolledStudents: mongoose.Types.ObjectId[], teacher = teacherId) {
  return Class.create({
    teacherId: teacher,
    title: "Tajweed I",
    subject: "quran",
    startTime: new Date("2026-08-01T10:00:00Z"),
    endTime: new Date("2026-08-01T11:00:00Z"),
    price: 100,
    maxStudents: 5,
    enrolledStudents,
    meetingRoomName: `iwan-class-${new mongoose.Types.ObjectId()}`,
  });
}

function makeExam(classId: mongoose.Types.ObjectId, deadline: Date, teacher = teacherId) {
  return Exam.create({
    classId,
    teacherId: teacher,
    title: "Unit 1",
    deadline,
    questions: [{ type: "essay", text: "Explain", marks: 5 }],
  });
}

function handIn(examId: mongoose.Types.ObjectId, student: mongoose.Types.ObjectId, needsReview: boolean) {
  return ExamSubmission.create({ examId, studentId: student, answers: [], score: 0, needsReview });
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([
    Class.deleteMany({}),
    Exam.deleteMany({}),
    ExamSubmission.deleteMany({}),
    AssignmentSubmission.deleteMany({}),
  ]);
});

describe("countExamsDue", () => {
  it("counts_an_open_exam_the_student_has_not_handed_in", async () => {
    const cls = await makeClass([studentId]);
    await makeExam(cls._id, AHEAD);

    expect(await countExamsDue(studentId.toString(), NOW)).toBe(1);
  });

  it("leaves_out_an_exam_already_handed_in", async () => {
    const cls = await makeClass([studentId]);
    const exam = await makeExam(cls._id, AHEAD);
    await handIn(exam._id, studentId, false);

    expect(await countExamsDue(studentId.toString(), NOW)).toBe(0);
  });

  // A missed exam can no longer be done, so it is not something "to do".
  it("leaves_out_an_exam_whose_deadline_has_passed", async () => {
    const cls = await makeClass([studentId]);
    await makeExam(cls._id, PAST);

    expect(await countExamsDue(studentId.toString(), NOW)).toBe(0);
  });

  it("leaves_out_exams_of_classes_the_student_is_not_in", async () => {
    const cls = await makeClass([]);
    await makeExam(cls._id, AHEAD);

    expect(await countExamsDue(studentId.toString(), NOW)).toBe(0);
  });
});

describe("countTeacherTodo", () => {
  it("counts_only_sheets_that_still_wait_for_marks", async () => {
    const cls = await makeClass([studentId]);
    const exam = await makeExam(cls._id, AHEAD);
    await handIn(exam._id, studentId, true);
    await handIn(exam._id, new mongoose.Types.ObjectId(), false);

    expect((await countTeacherTodo(teacherId.toString())).examsToMark).toBe(1);
  });

  it("counts_only_ungraded_assignments_of_the_teachers_classes", async () => {
    const mine = await makeClass([studentId]);
    const colleagues = await makeClass([studentId], new mongoose.Types.ObjectId());
    const file = { studentId, sessionNumber: 1, assignmentTitle: "HW", maxMarks: 10, fileData: "x", fileName: "a.pdf" };
    await AssignmentSubmission.create({ ...file, classId: mine._id, status: "pending" });
    await AssignmentSubmission.create({ ...file, classId: mine._id, status: "approved" });
    await AssignmentSubmission.create({ ...file, classId: colleagues._id, status: "pending" });

    expect((await countTeacherTodo(teacherId.toString())).assignmentsToGrade).toBe(1);
  });

  it("does_not_count_a_colleagues_exam_sheets", async () => {
    const other = new mongoose.Types.ObjectId();
    const cls = await makeClass([studentId], other);
    const exam = await makeExam(cls._id, AHEAD, other);
    await handIn(exam._id, studentId, true);

    expect((await countTeacherTodo(teacherId.toString())).examsToMark).toBe(0);
  });
});
