import { describe, it, expect } from "vitest";
import {
  MAX_IMAGE_PROMPT_CHARS,
  buildArtBriefPrompt,
  buildClassImageKey,
  buildImagePrompt,
  classImagePath,
  classSharePath,
  motifForSubject,
  parseArtBrief,
} from "@/lib/classArt";

describe("motifForSubject", () => {
  it("matches a subject written in Arabic", () => {
    expect(motifForSubject("تحفيظ قرآن")).toContain("book");
  });

  it("matches the same subject written in English, whatever the case", () => {
    expect(motifForSubject("Quran memorisation")).toBe(motifForSubject("قرآن"));
  });

  it("falls back to the neutral motif for a subject nobody listed", () => {
    expect(motifForSubject("astronomy")).toContain("study corner");
  });
});

describe("buildArtBriefPrompt", () => {
  it("carries the class details and omits the description line when there is none", () => {
    const prompt = buildArtBriefPrompt({ title: "Tajweed 101", subject: "tajweed" });
    expect(prompt).toContain("Tajweed 101");
    expect(prompt).toContain("tajweed");
    expect(prompt).not.toContain("Description:");
  });
});

describe("parseArtBrief", () => {
  it("accepts the model's JSON string", () => {
    expect(parseArtBrief('{"brief":"a lantern"}')).toEqual({ brief: "a lantern" });
  });

  it("throws when the brief is missing rather than drawing a generic picture", () => {
    expect(() => parseArtBrief({})).toThrow();
    expect(() => parseArtBrief({ brief: "   " })).toThrow();
  });
});

describe("buildImagePrompt", () => {
  it("carries the brief and forbids lettering, which these models cannot spell", () => {
    const prompt = buildImagePrompt({ brief: "a lantern" });
    expect(prompt).toContain("a lantern");
    expect(prompt).toContain("no letters");
    expect(prompt).toContain("no calligraphy");
  });

  it("stays within the length the image API accepts", () => {
    const prompt = buildImagePrompt({ brief: "x".repeat(5000) });
    expect(prompt.length).toBeLessThanOrEqual(MAX_IMAGE_PROMPT_CHARS);
  });
});

describe("buildClassImageKey", () => {
  it("gives every rendering its own key, so caches never serve a stale picture", () => {
    const first = buildClassImageKey("abc", new Date("2026-09-12T10:00:00Z"));
    const second = buildClassImageKey("abc", new Date("2026-09-12T10:00:01Z"));
    expect(first).not.toBe(second);
    expect(first.startsWith("class-images/abc/")).toBe(true);
  });
});

describe("classImagePath", () => {
  it("versions the URL with the generation time", () => {
    const at = new Date("2026-09-12T10:00:00Z");
    expect(classImagePath("abc", at)).toBe(`/api/classes/abc/image?v=${at.getTime()}`);
  });

  it("accepts the ISO string the API sends to the browser", () => {
    const at = new Date("2026-09-12T10:00:00Z");
    expect(classImagePath("abc", at.toISOString())).toBe(classImagePath("abc", at));
  });

  it("returns nothing for a class with no picture yet", () => {
    expect(classImagePath("abc", null)).toBeNull();
    expect(classImagePath("abc", undefined)).toBeNull();
  });

  it("returns nothing for an unparsable stamp instead of a broken URL", () => {
    expect(classImagePath("abc", "not-a-date")).toBeNull();
  });
});

describe("classSharePath", () => {
  it("points at the locale's public class page", () => {
    expect(classSharePath("ar", "abc")).toBe("/ar/classes/abc");
  });
});
