// Exams a teacher sets for a class: the rules for what a valid exam and a valid
// answer sheet look like, and how marks are worked out. No database here.

export type QuestionType = "choice" | "true_false" | "essay";
export const QUESTION_TYPES: readonly QuestionType[] = ["choice", "true_false", "essay"];

export const MAX_TITLE_LENGTH = 200;
export const MAX_QUESTIONS = 50;
export const MAX_QUESTION_LENGTH = 2000;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;
export const MAX_OPTION_LENGTH = 300;
export const MAX_QUESTION_MARKS = 100;
export const MAX_ESSAY_LENGTH = 10000;

export interface ExamQuestion {
  id: string;
  type: QuestionType;
  text: string;
  marks: number;
  /** Multiple choice only. */
  options?: string[];
  /** Multiple choice only: position of the right option. */
  correctOption?: number;
  /** True-or-false only. */
  correctAnswer?: boolean;
}

/** A question as typed by the teacher, before it has an id. */
export type NewExamQuestion = Omit<ExamQuestion, "id">;

export interface NewExam {
  title: string;
  deadline: Date;
  questions: NewExamQuestion[];
}

export type Validation<T> = { ok: true; value: T } | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateQuestion(raw: unknown, position: number): Validation<NewExamQuestion> {
  const where = `Question ${position}`;
  if (!isRecord(raw)) return fail(`${where} is malformed`);

  const type = raw.type;
  if (typeof type !== "string" || !(QUESTION_TYPES as readonly string[]).includes(type)) {
    return fail(`${where} has an unknown type`);
  }
  const text = typeof raw.text === "string" ? raw.text.trim() : "";
  if (text.length === 0 || text.length > MAX_QUESTION_LENGTH) {
    return fail(`${where} needs a text of at most ${MAX_QUESTION_LENGTH} characters`);
  }
  const marks = raw.marks;
  if (typeof marks !== "number" || !Number.isInteger(marks) || marks < 1 || marks > MAX_QUESTION_MARKS) {
    return fail(`${where} needs whole marks between 1 and ${MAX_QUESTION_MARKS}`);
  }

  if (type === "choice") {
    if (!Array.isArray(raw.options)) return fail(`${where} needs options`);
    const options = raw.options.map((option) => (typeof option === "string" ? option.trim() : ""));
    if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) {
      return fail(`${where} needs ${MIN_OPTIONS} to ${MAX_OPTIONS} options`);
    }
    if (options.some((option) => option.length === 0 || option.length > MAX_OPTION_LENGTH)) {
      return fail(`${where} has an empty or too long option`);
    }
    const correctOption = raw.correctOption;
    if (
      typeof correctOption !== "number" ||
      !Number.isInteger(correctOption) ||
      correctOption < 0 ||
      correctOption >= options.length
    ) {
      return fail(`${where} needs its right option marked`);
    }
    return { ok: true, value: { type, text, marks, options, correctOption } };
  }

  if (type === "true_false") {
    if (typeof raw.correctAnswer !== "boolean") return fail(`${where} needs its right answer marked`);
    return { ok: true, value: { type, text, marks, correctAnswer: raw.correctAnswer } };
  }

  return { ok: true, value: { type: "essay", text, marks } };
}

/**
 * The title and deadline every piece of set work has (an exam, homework).
 * `what` names it in the error ("exam"); `now` decides whether the deadline
 * is still ahead.
 */
export function validateTitleAndDeadline(
  raw: Record<string, unknown>,
  now: Date,
  what: string,
): Validation<{ title: string; deadline: Date }> {
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  if (title.length === 0 || title.length > MAX_TITLE_LENGTH) {
    return fail(`The ${what} needs a title of at most ${MAX_TITLE_LENGTH} characters`);
  }
  const deadline = typeof raw.deadline === "string" ? new Date(raw.deadline) : null;
  if (!deadline || Number.isNaN(deadline.getTime())) return fail(`The ${what} needs a deadline`);
  if (deadline.getTime() <= now.getTime()) return fail("The deadline must be in the future");
  return { ok: true, value: { title, deadline } };
}

/** Checks what a teacher sent when creating an exam. `now` decides whether the
 *  deadline is still ahead. */
export function validateNewExam(raw: unknown, now: Date): Validation<NewExam> {
  if (!isRecord(raw)) return fail("Malformed exam");

  const head = validateTitleAndDeadline(raw, now, "exam");
  if (!head.ok) return head;
  const { title, deadline } = head.value;

  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    return fail("The exam needs at least one question");
  }
  if (raw.questions.length > MAX_QUESTIONS) {
    return fail(`An exam can have at most ${MAX_QUESTIONS} questions`);
  }

  const questions: NewExamQuestion[] = [];
  for (const [index, rawQuestion] of raw.questions.entries()) {
    const checked = validateQuestion(rawQuestion, index + 1);
    if (!checked.ok) return checked;
    questions.push(checked.value);
  }
  return { ok: true, value: { title, deadline, questions } };
}

/** Full marks of an exam. */
export function examTotal(questions: readonly { marks: number }[]): number {
  return questions.reduce((sum, question) => sum + question.marks, 0);
}

/** Whether answers may still be handed in. The deadline moment itself is late. */
export function isExamOpen(deadline: Date, now: Date): boolean {
  return now.getTime() < deadline.getTime();
}

/** A question as a student may see it while the exam is open: no right answers. */
export function withoutAnswerKey(question: ExamQuestion): ExamQuestion {
  const { id, type, text, marks, options } = question;
  return options ? { id, type, text, marks, options } : { id, type, text, marks };
}

/** One answer on a sheet. Exactly the field matching the question type is set;
 *  all three are absent when the question was left blank. */
export interface ExamAnswer {
  questionId: string;
  option?: number;
  value?: boolean;
  text?: string;
  /** Marks given; null while an essay waits for the teacher. */
  marks: number | null;
}

export interface GradedSheet {
  answers: ExamAnswer[];
  /** Sum of the marks given so far. */
  score: number;
  /** True while at least one essay waits for the teacher. */
  needsReview: boolean;
}

function sheetOf(answers: ExamAnswer[]): GradedSheet {
  return {
    answers,
    score: answers.reduce((sum, answer) => sum + (answer.marks ?? 0), 0),
    needsReview: answers.some((answer) => answer.marks === null),
  };
}

/**
 * Reads a student's answers against the exam and marks what can be marked
 * without a person: multiple choice and true-or-false. Essays wait for the
 * teacher. A question left blank scores zero; an answer of the wrong kind, or
 * for a question the exam does not have, rejects the whole sheet.
 */
export function gradeAnswers(questions: readonly ExamQuestion[], raw: unknown): Validation<GradedSheet> {
  if (!Array.isArray(raw)) return fail("Malformed answers");

  const given = new Map<string, Record<string, unknown>>();
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.questionId !== "string") return fail("Malformed answer");
    if (given.has(entry.questionId)) return fail("A question was answered twice");
    given.set(entry.questionId, entry);
  }
  const known = new Set(questions.map((question) => question.id));
  for (const questionId of given.keys()) {
    if (!known.has(questionId)) return fail("An answer does not belong to this exam");
  }

  const answers: ExamAnswer[] = [];
  for (const question of questions) {
    const entry = given.get(question.id);
    const questionId = question.id;

    if (question.type === "choice") {
      const option = entry?.option;
      if (option === undefined || option === null) {
        answers.push({ questionId, marks: 0 });
        continue;
      }
      const optionCount = question.options?.length ?? 0;
      if (typeof option !== "number" || !Number.isInteger(option) || option < 0 || option >= optionCount) {
        return fail("An answer picks an option that does not exist");
      }
      answers.push({ questionId, option, marks: option === question.correctOption ? question.marks : 0 });
      continue;
    }

    if (question.type === "true_false") {
      const value = entry?.value;
      if (value === undefined || value === null) {
        answers.push({ questionId, marks: 0 });
        continue;
      }
      if (typeof value !== "boolean") return fail("A true-or-false answer is malformed");
      answers.push({ questionId, value, marks: value === question.correctAnswer ? question.marks : 0 });
      continue;
    }

    const text = entry?.text;
    if (text !== undefined && text !== null && typeof text !== "string") {
      return fail("A written answer is malformed");
    }
    const written = (text ?? "").trim();
    if (written.length > MAX_ESSAY_LENGTH) {
      return fail(`A written answer can have at most ${MAX_ESSAY_LENGTH} characters`);
    }
    // Nothing written needs no reading: it scores zero straight away.
    answers.push(written.length === 0 ? { questionId, marks: 0 } : { questionId, text: written, marks: null });
  }
  return { ok: true, value: sheetOf(answers) };
}

/**
 * Applies the teacher's marks for essay answers to a sheet. Only essays can be
 * marked by hand, each between zero and the question's marks; essays not named
 * keep whatever they had.
 */
export function applyEssayMarks(
  questions: readonly ExamQuestion[],
  answers: readonly ExamAnswer[],
  raw: unknown,
): Validation<GradedSheet> {
  if (!isRecord(raw)) return fail("Malformed marks");
  const byId = new Map(questions.map((question) => [question.id, question]));

  for (const [questionId, marks] of Object.entries(raw)) {
    const question = byId.get(questionId);
    if (!question || question.type !== "essay") return fail("Only written answers are marked by hand");
    if (typeof marks !== "number" || !Number.isInteger(marks) || marks < 0 || marks > question.marks) {
      return fail(`Marks must be whole numbers between 0 and ${question.marks}`);
    }
  }

  const marked = answers.map((answer) => {
    const marks = raw[answer.questionId];
    return typeof marks === "number" ? { ...answer, marks } : { ...answer };
  });
  return { ok: true, value: sheetOf(marked) };
}
