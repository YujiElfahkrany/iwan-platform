// The approved notes as a PDF students can keep: one page section per
// language. Server-only (reads the font files off disk).
import path from "node:path";
import PDFDocument from "pdfkit";
import type { SessionNote } from "@/lib/sessionNotes";

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
/** Amiri covers Arabic (and Latin); Spectral covers Latin and Cyrillic. These
 *  are the site's own body fonts. */
const FONTS = {
  arabic: path.join(FONT_DIR, "Amiri-Regular.ttf"),
  arabicBold: path.join(FONT_DIR, "Amiri-Bold.ttf"),
  latin: path.join(FONT_DIR, "Spectral-Regular.ttf"),
  latinBold: path.join(FONT_DIR, "Spectral-SemiBold.ttf"),
};

const ARABIC_LETTERS = /[\u0600-\u06FF]/;
const LINE_GAP = 3;

/** Arabic text is set right-aligned in the Arabic font; anything else left-aligned. */
export function textDirection(text: string): "rtl" | "ltr" {
  return ARABIC_LETTERS.test(text) ? "rtl" : "ltr";
}

const SECTIONS = [
  { locale: "ar", heading: "ملاحظات الحصة" },
  { locale: "en", heading: "Session notes" },
  { locale: "ru", heading: "Заметки к занятию" },
] as const;

/**
 * Splits text into lines no wider than `maxWidth`, breaking between words. A
 * word wider than a whole line gets a line of its own rather than being cut.
 */
export function wrapWords(text: string, maxWidth: number, measure: (line: string) => number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && measure(candidate) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const NO_BREAK_SPACE = "\u00A0";
/** An invisible Arabic character: it makes the font engine lay a piece out
 *  right to left even when the piece starts with a digit or punctuation. */
const ARABIC_LETTER_MARK = "\u061C";

export interface TextRun {
  text: string;
  rtl: boolean;
}

/** Punctuation that belongs to the Arabic sentence even when it follows a Latin word or a number. */
const TRAILING_PUNCTUATION = /[.,:;!?،؛]+$/;
const PUNCTUATION_ONLY = /^[.,:;!?،؛]+$/;

/**
 * Splits one Arabic line into pieces in reading order: Arabic pieces (laid
 * out right to left) and pieces of Latin or Cyrillic words and numbers (left
 * to right), like "كتاب" · "Al-Arabiyya Bayna Yadayk" · "الجزء الأول". The
 * font engine reverses a whole line it lays out right to left, Latin words
 * and numbers included, so each piece is drawn on its own.
 */
export function splitRuns(line: string): TextRun[] {
  const runs: TextRun[] = [];
  const push = (text: string, rtl: boolean) => {
    const last = runs.at(-1);
    if (last && last.rtl === rtl) last.text += ` ${text}`;
    else runs.push({ text, rtl });
  };
  for (const word of line.split(/\s+/).filter(Boolean)) {
    if (ARABIC_LETTERS.test(word) || !/[\p{L}\p{N}]/u.test(word)) {
      push(word, true);
      continue;
    }
    // "12." ends an Arabic sentence: the full stop goes with the Arabic side.
    const punctuation = word.match(TRAILING_PUNCTUATION)?.[0] ?? "";
    push(word.slice(0, word.length - punctuation.length), false);
    if (punctuation) push(punctuation, true);
  }
  return runs;
}

/** File name of the attachment, the same in every mail client. */
export function notesPdfFileName(dateKey: string): string {
  return `session-notes-${dateKey}.pdf`;
}

/**
 * Builds the PDF: the title, the day, then the notes in Arabic, English and
 * Russian. Arabic paragraphs are laid out by `write` below (see there why).
 */
export function buildNotesPdf(input: { title: string; dateKey: string; note: SessionNote }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 56, info: { Title: `${input.title} — ${input.dateKey}` } });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const write = (text: string, size: number, bold = false) => {
      const rtl = textDirection(text) === "rtl";
      const font = rtl ? (bold ? FONTS.arabicBold : FONTS.arabic) : bold ? FONTS.latinBold : FONTS.latin;
      doc.font(font).fontSize(size);
      if (!rtl) {
        doc.text(text, { align: "left", lineGap: LINE_GAP });
        return;
      }
      // pdfkit's own line breaking drops a space inside right-to-left lines
      // and mirrors Latin words and numbers in them. So Arabic lines are
      // broken here, and each line is drawn piece by piece from the right
      // edge, with no-break spaces (which pdfkit keeps).
      const left = doc.page.margins.left;
      const right = doc.page.width - doc.page.margins.right;
      const space = doc.widthOfString(NO_BREAK_SPACE);
      const shown = (run: TextRun) =>
        run.rtl ? ARABIC_LETTER_MARK + run.text.replaceAll(" ", NO_BREAK_SPACE) : run.text.replaceAll(" ", NO_BREAK_SPACE);
      const measure = (line: string) => doc.widthOfString(line.replaceAll(" ", NO_BREAK_SPACE));
      for (const line of wrapWords(text, right - left, measure)) {
        const lineHeight = doc.currentLineHeight(true) + LINE_GAP;
        if (doc.y + lineHeight > doc.page.height - doc.page.margins.bottom) doc.addPage();
        const y = doc.y;
        let x = right;
        for (const [i, run] of splitRuns(line).entries()) {
          // A full stop split off a number sits right against it, no space.
          if (i > 0 && !PUNCTUATION_ONLY.test(run.text)) x -= space;
          const piece = shown(run);
          x -= doc.widthOfString(piece);
          doc.text(piece, x, y, { lineBreak: false });
        }
        doc.x = left;
        doc.y = y + lineHeight;
      }
    };

    write(input.title, 18, true);
    doc.font(FONTS.latin).fontSize(11).fillColor("#555555").text(input.dateKey).fillColor("black");

    for (const { locale, heading } of SECTIONS) {
      doc.moveDown(1.2);
      write(heading, 13, true);
      doc.moveDown(0.3);
      for (const paragraph of input.note[locale].split("\n").filter((line) => line.trim() !== "")) {
        write(paragraph, 12);
        doc.moveDown(0.3);
      }
    }
    doc.end();
  });
}
