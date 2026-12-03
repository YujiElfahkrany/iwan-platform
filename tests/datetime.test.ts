import { describe, expect, it } from "vitest";
import { formatSessionDate, PLATFORM_TIMEZONE, zonedTimeText } from "@/lib/datetime";

// 2026-07-20T18:00:00Z is 21:00 in Cairo (UTC+3, EEST) on Monday 20 July 2026.
const ISO = "2026-07-20T18:00:00.000Z";

describe("formatSessionDate", () => {
  it("formats in the given timezone (Cairo)", () => {
    const s = formatSessionDate(ISO, "en", PLATFORM_TIMEZONE);
    expect(s).toContain("Mon");
    expect(s).toContain("20");
    expect(s).toContain("Jul");
    expect(s).toContain("21:00");
  });

  it("formats in UTC when asked", () => {
    const s = formatSessionDate(ISO, "en", "UTC");
    expect(s).toContain("18:00");
  });

  it("is independent of the machine timezone when timeZone is given", () => {
    expect(formatSessionDate(ISO, "en", "America/New_York")).toContain("14:00");
  });

  it("uses Arabic locale formatting for ar", () => {
    const s = formatSessionDate(ISO, "ar", PLATFORM_TIMEZONE);
    expect(s).toContain("يوليو");
  });

  it("uses Russian locale formatting for ru", () => {
    const s = formatSessionDate(ISO, "ru", PLATFORM_TIMEZONE);
    expect(s).toContain("июл");
  });

  it("falls back to English formatting for unknown locales", () => {
    // Guards the fallback path: an unmapped locale must never throw or
    // silently switch language based on server environment.
    const s = formatSessionDate(ISO, "fr", PLATFORM_TIMEZONE);
    expect(s).toContain("Jul");
  });
});

describe("zonedTimeText", () => {
  // 08:00 UTC on 3 December 2026 is 10:00 in Cairo (UTC+2 in winter).
  const start = new Date("2026-12-03T08:00:00Z");

  it("names Egypt's time and adds the viewer's own clock", () => {
    const text = zonedTimeText({ start, locale: "en", viewerTimeZone: "Europe/London", variant: "datetime" });
    expect(text.main).toBe("Thu, 3 Dec 2026, 10:00 Egypt Time");
    expect(text.local).toBe("08:00 United Kingdom Time");
  });

  // Nothing to convert for someone whose clock already reads Egypt's time.
  it("adds nothing for a viewer in Egypt", () => {
    expect(zonedTimeText({ start, locale: "en", viewerTimeZone: "Africa/Cairo", variant: "datetime" }).local).toBeNull();
  });

  // Same wall clock in another zone name (Johannesburg is also UTC+2 in December).
  it("adds nothing when the viewer's clock reads the same", () => {
    expect(zonedTimeText({ start, locale: "en", viewerTimeZone: "Africa/Johannesburg", variant: "datetime" }).local).toBeNull();
  });

  // 22:00 in Cairo is already the next morning in Tokyo: the day must show.
  it("names the viewer's day when it is a different day for them", () => {
    const late = new Date("2026-12-03T20:00:00Z");
    expect(zonedTimeText({ start: late, locale: "en", viewerTimeZone: "Asia/Tokyo", variant: "datetime" }).local).toBe(
      "Fri 4 Dec, 05:00 Japan Time",
    );
  });

  it("shows a span as start–end in both zones", () => {
    const end = new Date("2026-12-03T09:00:00Z");
    const text = zonedTimeText({ start, end, locale: "en", viewerTimeZone: "Europe/London", variant: "time" });
    expect(text).toEqual({ main: "10:00–11:00 Egypt Time", local: "08:00–09:00 United Kingdom Time" });
  });

  it("speaks the reader's language", () => {
    expect(zonedTimeText({ start, locale: "ar", viewerTimeZone: "Africa/Cairo", variant: "time" }).main).toContain("توقيت مصر");
  });
});
