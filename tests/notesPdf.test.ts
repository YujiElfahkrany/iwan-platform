// The PDF attached to the approved-notes email (lib/notesPdf.ts). Rendering is
// checked by eye (see the docs); these tests pin what code decides.
import { describe, expect, it } from "vitest";
import { buildNotesPdf, notesPdfFileName, splitRuns, textDirection, wrapWords } from "@/lib/notesPdf";

describe("textDirection", () => {
  it("sets Arabic right to left", () => {
    expect(textDirection("درسنا اليوم")).toBe("rtl");
  });

  // An Arabic class title with a Latin word is still an Arabic line.
  it("treats mixed Arabic and Latin text as Arabic", () => {
    expect(textDirection("كتاب Al-Arabiyya")).toBe("rtl");
  });

  it("sets English and Russian left to right", () => {
    expect(textDirection("Homework: page 5")).toBe("ltr");
    expect(textDirection("Домашнее задание")).toBe("ltr");
  });
});

describe("wrapWords", () => {
  // One unit per character keeps the arithmetic obvious.
  const measure = (line: string) => line.length;

  it("keeps words together on a line while they fit", () => {
    expect(wrapWords("aa bb cc", 5, measure)).toEqual(["aa bb", "cc"]);
  });

  // The limit itself still fits; one more character does not.
  it("fills a line exactly to the width", () => {
    expect(wrapWords("aa bb", 5, measure)).toEqual(["aa bb"]);
    expect(wrapWords("aa bbb", 5, measure)).toEqual(["aa", "bbb"]);
  });

  it("gives an over-long word its own line instead of cutting it", () => {
    expect(wrapWords("a verylongword b", 4, measure)).toEqual(["a", "verylongword", "b"]);
  });

  it("ignores repeated and edge spaces", () => {
    expect(wrapWords("  aa   bb ", 10, measure)).toEqual(["aa bb"]);
  });
});

describe("splitRuns", () => {
  it("keeps an all-Arabic line as one piece", () => {
    expect(splitRuns("درسنا اليوم")).toEqual([{ text: "درسنا اليوم", rtl: true }]);
  });

  // A book title inside an Arabic sentence must stay readable left to right.
  it("gives a run of Latin words its own left-to-right piece", () => {
    expect(splitRuns("كتاب Al-Arabiyya Bayna Yadayk الجزء")).toEqual([
      { text: "كتاب", rtl: true },
      { text: "Al-Arabiyya Bayna Yadayk", rtl: false },
      { text: "الجزء", rtl: true },
    ]);
  });

  // The sentence's full stop belongs to the Arabic side, after the number.
  it("moves punctuation after a number back to the Arabic side", () => {
    expect(splitRuns("إلى 12.")).toEqual([
      { text: "إلى", rtl: true },
      { text: "12", rtl: false },
      { text: ".", rtl: true },
    ]);
  });

  it("starts with a left-to-right piece when the line does", () => {
    expect(splitRuns("Al-Arabiyya الجزء")[0]).toEqual({ text: "Al-Arabiyya", rtl: false });
  });
});

describe("notesPdfFileName", () => {
  it("names the file after the session day", () => {
    expect(notesPdfFileName("2026-12-02")).toBe("session-notes-2026-12-02.pdf");
  });
});

describe("buildNotesPdf", () => {
  it("produces a PDF from notes in all three languages", async () => {
    const pdf = await buildNotesPdf({
      title: "الأربعون النووية",
      dateKey: "2026-12-02",
      note: { ar: "درسنا الحديث الأول.\nالواجب: الحفظ.", en: "We studied the first hadith.", ru: "Изучили первый хадис." },
    });

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1000);
  });
});
