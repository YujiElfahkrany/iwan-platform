import { PLATFORM_TIMEZONE as TIMEZONE } from "@/lib/datetime";

function weekdayInTz(date: Date): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: TIMEZONE, weekday: "long" })
    .format(date)
    .toLowerCase();
}

function sameDayInTz(a: Date, b: Date): boolean {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(a) === fmt.format(b);
}

export const WEEKDAYS = ["saturday", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday"] as const;

const MINUTES_PER_DAY = 24 * 60;
const MS_PER_MINUTE = 60 * 1000;

/**
 * When a class meets on one weekday. A class without an entry for a weekday
 * meets that day at its first session's time and for its length.
 *
 * The start is kept the same way the first session's time already is: as a
 * time of day in UTC. The weekday itself is the platform-timezone weekday.
 */
export interface DayTime {
  day: string;
  /** Minutes after 00:00 UTC, 0..1439. */
  startUtcMinute: number;
  durationMinutes: number;
}

/** What the session maths needs to know about a class. */
export interface ClassSchedule {
  startTime: Date | string;
  endTime?: Date | string;
  daysOfWeek?: string[];
  dayTimes?: DayTime[];
}

export interface SessionSpan {
  start: Date;
  end: Date;
}

/** One weekday's own time, built from the start and end of a session on it. */
export function dayTimeFromInstants(day: string, start: Date, end: Date): DayTime {
  return {
    day,
    startUtcMinute: start.getUTCHours() * 60 + start.getUTCMinutes(),
    durationMinutes: Math.round((end.getTime() - start.getTime()) / MS_PER_MINUTE),
  };
}

/** A weekday's time as two instants on the calendar date of `base` (UTC), for
 *  showing it in a form or on a card in the viewer's own clock. */
export function dayTimeInstants(dayTime: DayTime, base: Date): SessionSpan {
  const start = new Date(base);
  start.setUTCHours(0, dayTime.startUtcMinute, 0, 0);
  return { start, end: new Date(start.getTime() + dayTime.durationMinutes * MS_PER_MINUTE) };
}

/**
 * Checks per-day times received from a client. Returns the cleaned list, or
 * null when anything is off: an unknown weekday, a weekday the class does not
 * meet on, a weekday named twice, or a time or length out of range.
 */
export function parseDayTimes(input: unknown, daysOfWeek: readonly string[]): DayTime[] | null {
  if (!Array.isArray(input)) return null;
  const seen = new Set<string>();
  const result: DayTime[] = [];
  for (const item of input) {
    if (typeof item !== "object" || item === null) return null;
    const { day, startUtcMinute, durationMinutes } = item as Record<string, unknown>;
    if (typeof day !== "string" || !(WEEKDAYS as readonly string[]).includes(day)) return null;
    if (!daysOfWeek.includes(day) || seen.has(day)) return null;
    if (!Number.isInteger(startUtcMinute) || (startUtcMinute as number) < 0 || (startUtcMinute as number) >= MINUTES_PER_DAY) return null;
    if (!Number.isInteger(durationMinutes) || (durationMinutes as number) < 1 || (durationMinutes as number) >= MINUTES_PER_DAY) return null;
    seen.add(day);
    result.push({ day, startUtcMinute: startUtcMinute as number, durationMinutes: durationMinutes as number });
  }
  return result;
}

/** The time of day (UTC minutes) and length of the class's session on a weekday. */
function patternFor(cls: ClassSchedule, day: string): { utcMinute: number; durationMs: number } {
  const own = cls.dayTimes?.find((d) => d.day === day);
  if (own) return { utcMinute: own.startUtcMinute, durationMs: own.durationMinutes * MS_PER_MINUTE };
  const start = new Date(cls.startTime);
  const durationMs = cls.endTime ? Math.max(new Date(cls.endTime).getTime() - start.getTime(), 0) : 0;
  return { utcMinute: start.getUTCHours() * 60 + start.getUTCMinutes(), durationMs };
}

/**
 * Every session of a recurring class on the UTC dates from `fromOffset` to
 * `toOffset` days around `ref`.
 *
 * A session keeps its UTC time of day, so the one on a given local calendar
 * day can sit on the UTC date before or after it (a session at 01:30 local has
 * the previous day's UTC date). Each weekday is therefore tried on each date
 * and kept only where the resulting instant really falls on that weekday.
 */
function sessionsAround(cls: ClassSchedule, ref: Date, fromOffset: number, toOffset: number): SessionSpan[] {
  const first = new Date(cls.startTime);
  const sessions: SessionSpan[] = [];
  for (let i = fromOffset; i <= toOffset; i++) {
    for (const day of cls.daysOfWeek ?? []) {
      const { utcMinute, durationMs } = patternFor(cls, day);
      const start = new Date(ref);
      start.setUTCDate(start.getUTCDate() + i);
      start.setUTCHours(0, utcMinute, 0, 0);
      if (start.getTime() < first.getTime()) continue; // course hasn't started yet
      if (weekdayInTz(start) !== day) continue;
      sessions.push({ start, end: new Date(start.getTime() + durationMs) });
    }
  }
  return sessions;
}

/** A one-off class's single session. */
function onlySession(cls: ClassSchedule): SessionSpan {
  const start = new Date(cls.startTime);
  return { start, end: cls.endTime ? new Date(cls.endTime) : start };
}

/**
 * The class session occurrence that falls on the same platform-timezone
 * calendar day as `day`, or null if the class has no session that day.
 * Recurring classes repeat on daysOfWeek, each weekday at its own time when
 * one is set and otherwise at startTime's time-of-day.
 */
export function classSessionOnDay(cls: ClassSchedule, day: Date): Date | null {
  if ((cls.daysOfWeek ?? []).length === 0) {
    const { start } = onlySession(cls);
    return sameDayInTz(start, day) ? start : null;
  }
  return sessionsAround(cls, day, -1, 1).find((s) => sameDayInTz(s.start, day))?.start ?? null;
}

/**
 * The class session nearest to `now`, with its end. One-off classes have the
 * one session; recurring classes repeat on daysOfWeek. Null if none applies.
 */
export function nearestClassSession(cls: ClassSchedule, now: Date = new Date()): SessionSpan | null {
  const only = onlySession(cls);
  if ((cls.daysOfWeek ?? []).length === 0) return only;

  const distance = (s: SessionSpan) => Math.abs(s.start.getTime() - now.getTime());
  let best: SessionSpan | null = null;
  for (const session of sessionsAround(cls, now, -1, 7)) {
    if (!best || distance(session) < distance(best)) best = session;
  }
  return best ?? (only.start.getTime() >= now.getTime() ? only : null);
}

/** Start of the class session nearest to `now`. See nearestClassSession. */
export function nearestClassSessionTime(cls: ClassSchedule, now: Date = new Date()): Date | null {
  return nearestClassSession(cls, now)?.start ?? null;
}

const JOIN_LEAD_MS = 10 * 60 * 1000;

/**
 * Resolves a booking's session time and whether it is joinable now.
 * Joinable from 10 minutes before the session starts until it ends.
 */
export function sessionJoinInfo(
  slot: { startTime: Date | string; endTime: Date | string } | null | undefined,
  cls: ClassSchedule | null | undefined,
  now: Date = new Date()
): { sessionTime: Date | null; canJoin: boolean } {
  let sessionTime: Date | null = null;
  let sessionEnd: Date | null = null;

  if (slot) {
    sessionTime = new Date(slot.startTime);
    sessionEnd = new Date(slot.endTime);
  } else if (cls) {
    const session = nearestClassSession(cls, now);
    sessionTime = session?.start ?? null;
    sessionEnd = session?.end ?? null;
  }

  const canJoin =
    !!sessionTime &&
    !!sessionEnd &&
    now.getTime() >= sessionTime.getTime() - JOIN_LEAD_MS &&
    now.getTime() <= sessionEnd.getTime();

  return { sessionTime, canJoin };
}

/**
 * How long one session lasts, as text: minutes below an hour, otherwise hours
 * with a decimal only when the duration is not a whole number of them.
 */
export function formatDuration(
  startIso: string,
  endIso: string,
  minuteLabel: string,
  hourLabel: string
): string {
  const mins = (new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000;
  if (mins < 60) return `${mins} ${minuteLabel}`;
  const hrs = mins / 60;
  return `${hrs === Math.floor(hrs) ? Math.floor(hrs) : hrs.toFixed(1)} ${hourLabel}`;
}
