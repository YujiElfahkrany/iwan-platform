import { describe, expect, it } from "vitest";
import {
  MAX_ESSAY_LENGTH,
  MAX_QUESTIONS,
  applyEssayMarks,
  examTotal,
  gradeAnswers,
  isExamOpen,
  validateNewExam,
  withoutAnswerKey,
  type ExamQuestion,
} from "@/lib/exams";
import { examAssignedEmail, examSubmittedEmail } from "@/lib/examEmails";

const NOW = new Date("2026-12-01T10:00:00Z");
const LATER = "2026-12-08T10:00:00Z";

const choice = { type: "choice", text: "Capital of Egypt?", marks: 2, options: ["Cairo", "Giza"], correctOption: 0 };
const trueFalse = { type: "true_false", text: "Noon sakinah has four rules", marks: 1, correctAnswer: true };
const essay = { type: "essay", text: "Explain idgham", marks: 5 };

function validExam(overrides: Record<string, unknown> = {}) {
  return { title: "Unit 1", deadline: LATER, questions: [choice, trueFalse, essay], ...overrides };
}

const QUESTIONS: ExamQuestion[] = [
  { id: "q1", ...choice } as ExamQuestion,
  { id: "q2", ...trueFalse } as ExamQuestion,
  { id: "q3", ...essay } as ExamQuestion,
];

describe("validateNewExam", () => {
  it("accepts_an_exam_with_all_three_question_types", () => {
    const result = validateNewExam(validExam(), NOW);

    expect(result.ok && result.value.questions.map((q) => q.type)).toEqual(["choice", "true_false", "essay"]);
  });

  it("trims_the_title_and_question_text", () => {
    const result = validateNewExam(validExam({ title: "  Unit 1  ", questions: [{ ...essay, text: "  Why?  " }] }), NOW);

    expect(result.ok && [result.value.title, result.value.questions[0].text]).toEqual(["Unit 1", "Why?"]);
  });

  it("rejects_an_empty_title", () => {
    expect(validateNewExam(validExam({ title: "   " }), NOW).ok).toBe(false);
  });

  // Students could never hand in an exam whose deadline is already behind them.
  it("rejects_a_deadline_that_is_not_in_the_future", () => {
    expect(validateNewExam(validExam({ deadline: NOW.toISOString() }), NOW).ok).toBe(false);
  });

  it("rejects_a_deadline_that_is_not_a_date", () => {
    expect(validateNewExam(validExam({ deadline: "soon" }), NOW).ok).toBe(false);
  });

  it("rejects_an_exam_without_questions", () => {
    expect(validateNewExam(validExam({ questions: [] }), NOW).ok).toBe(false);
  });

  it("rejects_more_questions_than_the_limit", () => {
    const tooMany = Array.from({ length: MAX_QUESTIONS + 1 }, () => essay);

    expect(validateNewExam(validExam({ questions: tooMany }), NOW).ok).toBe(false);
  });

  it("rejects_an_unknown_question_type", () => {
    expect(validateNewExam(validExam({ questions: [{ ...essay, type: "matching" }] }), NOW).ok).toBe(false);
  });

  it("rejects_marks_that_are_not_a_positive_whole_number", () => {
    for (const marks of [0, 1.5, -1, "2"]) {
      expect(validateNewExam(validExam({ questions: [{ ...essay, marks }] }), NOW).ok).toBe(false);
    }
  });

  it("rejects_a_choice_question_with_one_option", () => {
    const question = { ...choice, options: ["Cairo"], correctOption: 0 };

    expect(validateNewExam(validExam({ questions: [question] }), NOW).ok).toBe(false);
  });

  it("rejects_a_choice_question_with_a_blank_option", () => {
    const question = { ...choice, options: ["Cairo", "  "] };

    expect(validateNewExam(validExam({ questions: [question] }), NOW).ok).toBe(false);
  });

  // Without a marked right option the exam could not mark itself.
  it("rejects_a_choice_question_whose_right_option_is_out_of_range", () => {
    const question = { ...choice, correctOption: 2 };

    expect(validateNewExam(validExam({ questions: [question] }), NOW).ok).toBe(false);
  });

  it("rejects_a_true_false_question_without_a_right_answer", () => {
    const question = { type: "true_false", text: "Sky is blue", marks: 1 };

    expect(validateNewExam(validExam({ questions: [question] }), NOW).ok).toBe(false);
  });

  it("names_the_question_that_is_wrong", () => {
    const result = validateNewExam(validExam({ questions: [essay, { ...essay, text: "" }] }), NOW);

    expect(!result.ok && result.error).toContain("Question 2");
  });
});

describe("examTotal", () => {
  it("adds_up_the_marks_of_every_question", () => {
    expect(examTotal(QUESTIONS)).toBe(8);
  });
});

describe("isExamOpen", () => {
  it("is_open_before_the_deadline", () => {
    expect(isExamOpen(new Date(LATER), NOW)).toBe(true);
  });

  // The deadline is the first moment that is too late, not the last allowed one.
  it("is_closed_at_the_deadline_itself", () => {
    expect(isExamOpen(NOW, NOW)).toBe(false);
  });
});

describe("withoutAnswerKey", () => {
  it("removes_the_right_option_but_keeps_the_options", () => {
    expect(withoutAnswerKey(QUESTIONS[0])).toEqual({
      id: "q1",
      type: "choice",
      text: "Capital of Egypt?",
      marks: 2,
      options: ["Cairo", "Giza"],
    });
  });

  it("removes_the_right_answer_of_a_true_false_question", () => {
    expect(withoutAnswerKey(QUESTIONS[1])).not.toHaveProperty("correctAnswer");
  });
});

describe("gradeAnswers", () => {
  it("gives_full_marks_for_right_choice_and_true_false_answers", () => {
    const result = gradeAnswers(QUESTIONS, [
      { questionId: "q1", option: 0 },
      { questionId: "q2", value: true },
    ]);

    expect(result.ok && result.value.score).toBe(3);
  });

  it("gives_zero_for_wrong_answers", () => {
    const result = gradeAnswers(QUESTIONS, [
      { questionId: "q1", option: 1 },
      { questionId: "q2", value: false },
    ]);

    expect(result.ok && result.value.score).toBe(0);
  });

  // An essay cannot be marked by the machine, so the sheet waits for the teacher.
  it("leaves_a_written_answer_unmarked_and_flags_the_sheet_for_review", () => {
    const result = gradeAnswers(QUESTIONS, [{ questionId: "q3", text: " Merging letters " }]);

    expect(result.ok && result.value.needsReview).toBe(true);
    expect(result.ok && result.value.answers[2]).toEqual({ questionId: "q3", text: "Merging letters", marks: null });
  });

  // A blank essay has nothing to read; holding the sheet for review would only
  // delay the student's result.
  it("scores_a_blank_written_answer_zero_without_review", () => {
    const result = gradeAnswers(QUESTIONS, [{ questionId: "q3", text: "   " }]);

    expect(result.ok && result.value.needsReview).toBe(false);
    expect(result.ok && result.value.answers[2]).toEqual({ questionId: "q3", marks: 0 });
  });

  it("scores_unanswered_questions_zero_and_lists_every_question", () => {
    const result = gradeAnswers(QUESTIONS, []);

    expect(result.ok && result.value.answers.map((a) => [a.questionId, a.marks])).toEqual([
      ["q1", 0],
      ["q2", 0],
      ["q3", 0],
    ]);
  });

  it("rejects_an_option_the_question_does_not_have", () => {
    expect(gradeAnswers(QUESTIONS, [{ questionId: "q1", option: 5 }]).ok).toBe(false);
  });

  it("rejects_an_answer_for_a_question_outside_the_exam", () => {
    expect(gradeAnswers(QUESTIONS, [{ questionId: "other", option: 0 }]).ok).toBe(false);
  });

  // The second copy could otherwise override the first unnoticed.
  it("rejects_a_question_answered_twice", () => {
    const twice = [
      { questionId: "q1", option: 1 },
      { questionId: "q1", option: 0 },
    ];

    expect(gradeAnswers(QUESTIONS, twice).ok).toBe(false);
  });

  it("rejects_a_true_false_answer_that_is_not_a_boolean", () => {
    expect(gradeAnswers(QUESTIONS, [{ questionId: "q2", value: "true" }]).ok).toBe(false);
  });

  it("rejects_a_written_answer_over_the_length_limit", () => {
    const long = "a".repeat(MAX_ESSAY_LENGTH + 1);

    expect(gradeAnswers(QUESTIONS, [{ questionId: "q3", text: long }]).ok).toBe(false);
  });

  it("rejects_answers_that_are_not_a_list", () => {
    expect(gradeAnswers(QUESTIONS, { q1: 0 }).ok).toBe(false);
  });
});

describe("applyEssayMarks", () => {
  const sheet = [
    { questionId: "q1", option: 0, marks: 2 },
    { questionId: "q2", value: false, marks: 0 },
    { questionId: "q3", text: "Merging letters", marks: null },
  ];

  it("adds_the_teachers_mark_and_finishes_the_review", () => {
    const result = applyEssayMarks(QUESTIONS, sheet, { q3: 4 });

    expect(result.ok && [result.value.score, result.value.needsReview]).toEqual([6, false]);
  });

  it("allows_a_mark_to_be_changed_later", () => {
    const marked = [...sheet.slice(0, 2), { ...sheet[2], marks: 4 }];

    const result = applyEssayMarks(QUESTIONS, marked, { q3: 1 });

    expect(result.ok && result.value.score).toBe(3);
  });

  it("rejects_more_marks_than_the_question_carries", () => {
    expect(applyEssayMarks(QUESTIONS, sheet, { q3: 6 }).ok).toBe(false);
  });

  it("rejects_negative_marks", () => {
    expect(applyEssayMarks(QUESTIONS, sheet, { q3: -1 }).ok).toBe(false);
  });

  // Machine-marked questions have one right answer; a hand mark would let the
  // score disagree with the answer key.
  it("rejects_hand_marks_for_a_choice_question", () => {
    expect(applyEssayMarks(QUESTIONS, sheet, { q1: 0 }).ok).toBe(false);
  });

  it("does_not_change_the_sheet_it_was_given", () => {
    applyEssayMarks(QUESTIONS, sheet, { q3: 4 });

    expect(sheet[2].marks).toBeNull();
  });
});

describe("exam emails", () => {
  const facts = { examTitle: "Unit <1>", classTitle: "Tajweed & more", appUrl: "https://example.test" };

  // Titles and names are typed by users and land inside HTML.
  it("escapes_user_text_in_the_student_email", () => {
    const email = examAssignedEmail({ ...facts, examId: "e1", studentName: "<b>Ala</b>", deadline: new Date(LATER) });

    expect(email.html).toContain("Unit &lt;1&gt;");
    expect(email.html).toContain("&lt;b&gt;Ala&lt;/b&gt;");
    expect(email.html).not.toContain("<b>Ala</b>");
  });

  it("links_the_student_straight_to_the_exam_in_each_language", () => {
    const email = examAssignedEmail({ ...facts, examId: "e1", studentName: "Ala", deadline: new Date(LATER) });

    for (const locale of ["ar", "en", "ru"]) {
      expect(email.html).toContain(`https://example.test/${locale}/dashboard/student/exams/e1`);
    }
  });

  it("tells_the_teacher_when_written_answers_wait_for_marks", () => {
    const email = examSubmittedEmail({ ...facts, teacherName: "Mona", studentName: "Ala", needsReview: true });

    expect(email.html).toContain("waiting for your marks");
  });

  it("leaves_that_line_out_when_everything_was_marked_automatically", () => {
    const email = examSubmittedEmail({ ...facts, teacherName: "Mona", studentName: "Ala", needsReview: false });

    expect(email.html).not.toContain("waiting for your marks");
  });
});
