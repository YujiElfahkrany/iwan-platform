// Homework a teacher sets for a class: what a valid one looks like, and
// whether a student may still hand it in. No database here.
import { isRecord, validateTitleAndDeadline, type Validation } from "@/lib/exams";

export const MAX_INSTRUCTIONS_LENGTH = 5000;
export const MAX_HOMEWORK_MARKS = 1000;

export interface NewHomework {
  title: string;
  instructions: string;
  maxMarks: number;
  deadline: Date;
}

/** Checks what a teacher sent when setting homework. `now` decides whether the
 *  deadline is still ahead. */
export function validateNewHomework(raw: unknown, now: Date): Validation<NewHomework> {
  if (!isRecord(raw)) return { ok: false, error: "Malformed homework" };

  const head = validateTitleAndDeadline(raw, now, "homework");
  if (!head.ok) return head;

  const instructions = typeof raw.instructions === "string" ? raw.instructions.trim() : "";
  if (instructions.length > MAX_INSTRUCTIONS_LENGTH) {
    return { ok: false, error: `Instructions can be at most ${MAX_INSTRUCTIONS_LENGTH} characters` };
  }
  const maxMarks = raw.maxMarks;
  if (typeof maxMarks !== "number" || !Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > MAX_HOMEWORK_MARKS) {
    return { ok: false, error: `Max marks must be a whole number between 1 and ${MAX_HOMEWORK_MARKS}` };
  }
  return { ok: true, value: { ...head.value, instructions, maxMarks } };
}
