// The free-tier limits the platform runs on, and the arithmetic around them.
// Pure: the readers in lib/limits/readers.ts fetch the numbers, this file
// decides what they mean. Shared by the admin dashboard card and the daily
// alert email, so both always agree.
import { transcriptDateKey } from "@/lib/sessionNotes";
import type { Stretch } from "@/lib/presenceRules";

export type LimitKey =
  | "agora_minutes"
  | "signaling_messages"
  | "signaling_peak"
  | "gemini_requests"
  | "gmail_sends"
  | "database_storage"
  | "recording_storage";

export type LimitUnit = "minutes" | "messages" | "people" | "requests" | "emails" | "bytes";

export interface LimitSpec {
  cap: number;
  unit: LimitUnit;
  /** The count resets every day or every month. */
  period: "day" | "month";
  /** True when the number is our own estimate rather than the provider's count. */
  estimate: boolean;
}

const MB = 1024 * 1024;
const GB = 1024 * MB;

/** Free-tier caps as published by each provider. */
export const LIMITS: Record<LimitKey, LimitSpec> = {
  agora_minutes: { cap: 10_000, unit: "minutes", period: "month", estimate: false },
  signaling_messages: { cap: 1_000_000, unit: "messages", period: "month", estimate: true },
  signaling_peak: { cap: 20, unit: "people", period: "month", estimate: false },
  gemini_requests: { cap: 250, unit: "requests", period: "day", estimate: false },
  gmail_sends: { cap: 500, unit: "emails", period: "day", estimate: false },
  database_storage: { cap: 512 * MB, unit: "bytes", period: "month", estimate: false },
  recording_storage: { cap: 10 * GB, unit: "bytes", period: "month", estimate: false },
};

export const LIMIT_KEYS = Object.keys(LIMITS) as LimitKey[];

/** Share of a cap at which the admin is warned. */
export const ALERT_SHARE = 0.8;

/**
 * Messaging has no usage API, so it is estimated from time spent in calls:
 * each person's captions send at most one interim message a second while
 * they speak (INTERIM_INTERVAL_MS), so one message per person-second in a
 * call is a ceiling that also leaves room for pen strokes and control messages.
 */
export const MESSAGES_PER_PERSON_SECOND = 1;

export type LimitReading =
  | { key: LimitKey; status: "ok"; used: number }
  /** The service is not set up on this deployment, so nothing is used. */
  | { key: LimitKey; status: "not_configured" }
  | { key: LimitKey; status: "error"; error: string };

/** How much of its cap a reading uses, 0..∞ (above 1 when over the cap). */
export function usedShare(reading: Extract<LimitReading, { status: "ok" }>): number {
  return reading.used / LIMITS[reading.key].cap;
}

/** Day (YYYY-MM-DD) or month (YYYY-MM) in the platform timezone. */
export function periodKey(period: "day" | "month", now: Date): string {
  const day = transcriptDateKey(now);
  return period === "day" ? day : day.slice(0, 7);
}

/** One warning the admin should get, with the key that makes it once-only. */
export interface DueAlert {
  reading: LimitReading;
  /** Unique per limit and period, so each crossing is reported once. */
  alertKey: string;
}

/**
 * The warnings for these readings: a limit at or above ALERT_SHARE once per
 * period, and a limit that could not be read once per day (a reader that
 * fails silently would hide exactly the limit it watches).
 */
export function alertsDue(readings: readonly LimitReading[], now: Date): DueAlert[] {
  const due: DueAlert[] = [];
  for (const reading of readings) {
    if (reading.status === "ok" && usedShare(reading) >= ALERT_SHARE) {
      due.push({ reading, alertKey: `${reading.key}:${periodKey(LIMITS[reading.key].period, now)}` });
    } else if (reading.status === "error") {
      due.push({ reading, alertKey: `${reading.key}:error:${periodKey("day", now)}` });
    }
  }
  return due;
}

/** The largest number of stretches that overlap at one moment. */
export function peakConcurrent(stretches: readonly Stretch[]): number {
  // Walk every start and end in time order; at equal times ends go first, so
  // one person leaving as another joins does not count as two at once.
  const events = stretches.flatMap((s) => [
    { at: s.from.getTime(), delta: 1 },
    { at: s.to.getTime(), delta: -1 },
  ]);
  events.sort((a, b) => a.at - b.at || a.delta - b.delta);
  let now = 0;
  let peak = 0;
  for (const e of events) {
    now += e.delta;
    peak = Math.max(peak, now);
  }
  return peak;
}

/**
 * Total call minutes in an Agora usage answer (GET /dev/v3/usage): the sum of
 * every audio and video duration of every day, which Agora reports in seconds.
 * Throws on an answer of another shape, so a changed API is reported as an
 * error instead of read as zero usage.
 */
export function agoraUsageMinutes(body: unknown): number {
  const usages = (body as { usages?: unknown })?.usages;
  if (!Array.isArray(usages)) throw new Error("Agora usage answer has no usages list");
  let seconds = 0;
  for (const day of usages) {
    const usage = (day as { usage?: unknown })?.usage;
    if (!usage || typeof usage !== "object") throw new Error("Agora usage day has no usage");
    for (const value of Object.values(usage)) {
      if (typeof value !== "number") throw new Error("Agora usage duration is not a number");
      seconds += value;
    }
  }
  return Math.round(seconds / 60);
}

/** First and current day of the month in UTC, the range Agora reports by. */
export function agoraMonthRange(now: Date): { from: string; to: string } {
  const to = now.toISOString().slice(0, 10);
  return { from: `${to.slice(0, 7)}-01`, to };
}

/** A reading's amount for people: "1,234", or "120 MB" / "1.4 GB" for storage. */
export function formatLimitAmount(unit: LimitUnit, amount: number): string {
  if (unit !== "bytes") return Math.round(amount).toLocaleString("en-US");
  if (amount >= GB) return `${(amount / GB).toLocaleString("en-US", { maximumFractionDigits: 1 })} GB`;
  return `${Math.round(amount / MB).toLocaleString("en-US")} MB`;
}
