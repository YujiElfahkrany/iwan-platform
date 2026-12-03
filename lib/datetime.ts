/** Canonical platform timezone (also used by lib/schedule.ts session math). */
export const PLATFORM_TIMEZONE = "Africa/Cairo";

/**
 * Formats a session date/time for display or emails.
 * Always pass an explicit timeZone so the output never depends on the
 * server's timezone (prod servers run in UTC, dev machines may not).
 */
/** Maps a platform locale to the BCP 47 tag used for date formatting. */
const DATE_FORMAT_LOCALES: Record<string, string> = {
  ar: "ar-EG",
  ru: "ru-RU",
  en: "en-GB",
};

export function formatSessionDate(
  iso: string | Date,
  locale: string,
  timeZone: string
): string {
  return new Date(iso).toLocaleDateString(DATE_FORMAT_LOCALES[locale] ?? "en-GB", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  });
}

/** Short name of a timezone as people say it: "Egypt Time", "توقيت مصر", "Москва". */
export function zoneLabel(timeZone: string, locale: string, at: Date): string {
  // The bare language, not the regional date locale: British English names
  // Cairo's zone "EET", plain English "Egypt Time".
  const part = new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: "shortGeneric" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
}

function clock(at: Date, locale: string, timeZone: string): string {
  return at.toLocaleTimeString(DATE_FORMAT_LOCALES[locale] ?? "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  });
}

function shortDay(at: Date, locale: string, timeZone: string): string {
  return at.toLocaleDateString(DATE_FORMAT_LOCALES[locale] ?? "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  });
}

function clockSpan(start: Date, end: Date | null, locale: string, timeZone: string): string {
  const from = clock(start, locale, timeZone);
  return end ? `${from}–${clock(end, locale, timeZone)}` : from;
}

export interface ZonedTimeText {
  /** In the platform's timezone, named: "Wed, 3 Dec 2026, 10:00 Egypt Time". */
  main: string;
  /** The same moment on the viewer's clock, or null when their clock reads the same. */
  local: string | null;
}

/**
 * A lesson time as the platform states it (Egypt) and as the viewer's own
 * clock reads it. "datetime" carries the full date; "time" only the clock
 * (for a day already shown nearby, like a slot under its date). The viewer's
 * version names the day only when it falls on another calendar day there.
 */
export function zonedTimeText(input: {
  start: Date;
  end?: Date | null;
  locale: string;
  viewerTimeZone: string;
  variant: "datetime" | "time";
}): ZonedTimeText {
  const { start, locale, viewerTimeZone, variant } = input;
  const end = input.end ?? null;
  const platformLabel = zoneLabel(PLATFORM_TIMEZONE, locale, start);
  const main =
    variant === "datetime" && !end
      ? `${formatSessionDate(start, locale, PLATFORM_TIMEZONE)} ${platformLabel}`
      : `${variant === "datetime" ? `${shortDay(start, locale, PLATFORM_TIMEZONE)}, ` : ""}${clockSpan(start, end, locale, PLATFORM_TIMEZONE)} ${platformLabel}`;

  const sameClock =
    clockSpan(start, end, locale, viewerTimeZone) === clockSpan(start, end, locale, PLATFORM_TIMEZONE) &&
    shortDay(start, locale, viewerTimeZone) === shortDay(start, locale, PLATFORM_TIMEZONE);
  if (sameClock) return { main, local: null };

  const otherDay = shortDay(start, locale, viewerTimeZone) !== shortDay(start, locale, PLATFORM_TIMEZONE);
  const viewerSpan = clockSpan(start, end, locale, viewerTimeZone);
  const viewerLabel = zoneLabel(viewerTimeZone, locale, start);
  return {
    main,
    local: `${otherDay ? `${shortDay(start, locale, viewerTimeZone)}, ` : ""}${viewerSpan} ${viewerLabel}`,
  };
}
