// Homework set after a class (lib/homework.ts, lib/homeworkEmails.ts). A
// mistake here lets a teacher publish homework students can never hand in,
// or sends students an email with markup a teacher typed.
import { describe, expect, it } from "vitest";
import { MAX_HOMEWORK_MARKS, MAX_INSTRUCTIONS_LENGTH, validateNewHomework } from "@/lib/homework";
import { afterSessionNote, homeworkAssignedEmail } from "@/lib/homeworkEmails";

const NOW = new Date("2026-12-05T10:00:00Z");
const LATER = "2026-12-12T10:00:00.000Z";
const valid = { title: "Write ten sentences", instructions: "Use the past tense.", maxMarks: 10, deadline: LATER };

describe("validateNewHomework", () => {
  it("accepts_a_complete_homework_and_trims_its_text", () => {
    const result = validateNewHomework({ ...valid, title: "  Verbs  ", instructions: " Page 5 " }, NOW);

    expect(result).toEqual({
      ok: true,
      value: { title: "Verbs", instructions: "Page 5", maxMarks: 10, deadline: new Date(LATER) },
    });
  });

  // Instructions are optional: the title alone can say it all.
  it("accepts_homework_without_instructions", () => {
    const result = validateNewHomework({ ...valid, instructions: undefined }, NOW);

    expect(result.ok && result.value.instructions).toBe("");
  });

  it("refuses_a_missing_title", () => {
    expect(validateNewHomework({ ...valid, title: " " }, NOW)).toMatchObject({ ok: false });
  });

  // A deadline already gone would publish homework nobody can hand in.
  it("refuses_a_deadline_that_has_passed", () => {
    const result = validateNewHomework({ ...valid, deadline: NOW.toISOString() }, NOW);

    expect(result).toEqual({ ok: false, error: "The deadline must be in the future" });
  });

  it("refuses_marks_that_are_not_a_whole_number_in_range", () => {
    for (const maxMarks of [0, 2.5, MAX_HOMEWORK_MARKS + 1, "10"]) {
      expect(validateNewHomework({ ...valid, maxMarks }, NOW)).toMatchObject({ ok: false });
    }
  });

  it("refuses_instructions_over_the_limit", () => {
    const instructions = "x".repeat(MAX_INSTRUCTIONS_LENGTH + 1);

    expect(validateNewHomework({ ...valid, instructions }, NOW)).toMatchObject({ ok: false });
  });

  it("refuses_a_body_that_is_not_an_object", () => {
    expect(validateNewHomework(null, NOW)).toEqual({ ok: false, error: "Malformed homework" });
  });
});

describe("homeworkAssignedEmail", () => {
  const facts = {
    studentName: "Ala",
    homeworkTitle: "Verbs",
    classTitle: "Nahw",
    instructions: "Line one\nLine two",
    maxMarks: 10,
    deadline: new Date(LATER),
    appUrl: "https://example.test",
  };

  it("links_each_language_to_the_homework_list", () => {
    const { html } = homeworkAssignedEmail(facts);

    for (const locale of ["ar", "en", "ru"]) {
      expect(html).toContain(`https://example.test/${locale}/dashboard/student/progress#homework`);
    }
  });

  // Titles, names and instructions are typed by users and land inside HTML.
  it("escapes_user_text", () => {
    const { html } = homeworkAssignedEmail({ ...facts, studentName: "<b>Ala</b>", instructions: "<script>x</script>" });

    expect(html).not.toContain("<b>Ala</b>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("keeps_the_teachers_line_breaks", () => {
    expect(homeworkAssignedEmail(facts).html).toContain("Line one<br>Line two");
  });

  it("leaves_the_instructions_paragraph_out_when_there_are_none", () => {
    const { html } = homeworkAssignedEmail({ ...facts, instructions: "" });

    expect(html).not.toContain("<p></p>");
  });
});

describe("afterSessionNote", () => {
  it("names_the_session_of_curriculum_work", () => {
    expect(afterSessionNote(3).en).toBe(" (after session 3)");
  });

  // Set homework belongs to no planned session; the emails must not say "session undefined".
  it("is_empty_for_set_homework", () => {
    expect(afterSessionNote(undefined)).toEqual({ ar: "", en: "", ru: "" });
  });
});
