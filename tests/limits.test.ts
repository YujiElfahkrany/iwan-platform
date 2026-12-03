// The free-tier limits check (lib/limits/*, lib/usageCounter.ts). A mistake
// here either stays silent while a service runs out (and suspends lessons,
// captions or the whole site), or emails the admin every day about the same
// limit until they stop reading the warnings.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  ALERT_SHARE,
  LIMITS,
  agoraMonthRange,
  agoraUsageMinutes,
  alertsDue,
  formatLimitAmount,
  peakConcurrent,
  periodKey,
  type LimitReading,
} from "@/lib/limits/rules";
import { buildLimitsEmail, runLimitCheck } from "@/lib/limits/alerts";
import { countUsage, usageToday } from "@/lib/usageCounter";
import { LimitAlert } from "@/models/LimitAlert";
import { UsageCounter } from "@/models/UsageCounter";

// 22:30 UTC on 3 December is already 4 December in Cairo (UTC+2).
const LATE_EVENING = new Date("2026-12-03T22:30:00Z");
const NOON = new Date("2026-12-03T10:00:00Z");
const t = (hhmm: string) => new Date(`2026-12-03T${hhmm}:00Z`);

describe("periodKey", () => {
  it("names the day and month in Cairo time, not UTC", () => {
    expect(periodKey("day", LATE_EVENING)).toBe("2026-12-04");
    expect(periodKey("month", LATE_EVENING)).toBe("2026-12");
  });
});

describe("peakConcurrent", () => {
  it("counts the most people in calls at the same moment", () => {
    const stretches = [
      { from: t("10:00"), to: t("11:00") },
      { from: t("10:30"), to: t("11:30") },
      { from: t("10:45"), to: t("10:50") },
      { from: t("12:00"), to: t("13:00") },
    ];
    expect(peakConcurrent(stretches)).toBe(3);
  });

  it("does not count one person leaving as another joins as two at once", () => {
    // A hand-over at the same minute is one connection after another, not two.
    const stretches = [
      { from: t("10:00"), to: t("11:00") },
      { from: t("11:00"), to: t("12:00") },
    ];
    expect(peakConcurrent(stretches)).toBe(1);
  });

  it("is zero for a month without calls", () => {
    expect(peakConcurrent([])).toBe(0);
  });
});

describe("agoraUsageMinutes", () => {
  it("adds every audio and video duration of every day, in minutes", () => {
    const body = {
      usages: [
        { date: "2026-12-01T00:00:00.000Z", usage: { durationAudioAll: 60, durationVideoHd: 1200 } },
        { date: "2026-12-02T00:00:00.000Z", usage: { durationVideo1080P: 540, durationVideo4K: 0 } },
      ],
    };
    expect(agoraUsageMinutes(body)).toBe(30);
  });

  it("rejects an answer of another shape instead of reading it as no usage", () => {
    // A changed API read as zero would hide the limit it is meant to watch.
    expect(() => agoraUsageMinutes({ data: [] })).toThrow();
    expect(() => agoraUsageMinutes({ usages: [{ usage: { durationVideoHd: "12" } }] })).toThrow();
  });
});

describe("agoraMonthRange", () => {
  it("asks from the first of the month to today, in UTC like Agora reports", () => {
    expect(agoraMonthRange(LATE_EVENING)).toEqual({ from: "2026-12-01", to: "2026-12-03" });
  });
});

describe("formatLimitAmount", () => {
  it("shows storage in MB below a gigabyte and in GB above", () => {
    expect(formatLimitAmount("bytes", 96 * 1024 * 1024)).toBe("96 MB");
    expect(formatLimitAmount("bytes", 1.5 * 1024 ** 3)).toBe("1.5 GB");
  });

  it("shows counts with thousands separators", () => {
    expect(formatLimitAmount("messages", 312000)).toBe("312,000");
  });
});

describe("alertsDue", () => {
  const near = (key: "gmail_sends" | "agora_minutes", share: number): LimitReading => ({
    key,
    status: "ok",
    used: LIMITS[key].cap * share,
  });

  it("warns at the alert share, not below it", () => {
    expect(alertsDue([near("gmail_sends", ALERT_SHARE)], NOON)).toHaveLength(1);
    expect(alertsDue([near("gmail_sends", ALERT_SHARE - 0.01)], NOON)).toHaveLength(0);
  });

  it("keys a daily limit by day and a monthly one by month, so each crossing is reported once", () => {
    const due = alertsDue([near("gmail_sends", 0.9), near("agora_minutes", 0.9)], NOON);
    expect(due.map((d) => d.alertKey)).toEqual(["gmail_sends:2026-12-03", "agora_minutes:2026-12"]);
  });

  it("reports a limit that could not be read, once a day", () => {
    const failed: LimitReading = { key: "recording_storage", status: "error", error: "403" };
    expect(alertsDue([failed], NOON).map((d) => d.alertKey)).toEqual(["recording_storage:error:2026-12-03"]);
  });

  it("stays quiet about a service that is not set up", () => {
    expect(alertsDue([{ key: "recording_storage", status: "not_configured" }], NOON)).toHaveLength(0);
  });
});

describe("buildLimitsEmail", () => {
  it("lists each limit with its usage and escapes the error text", () => {
    const due = alertsDue(
      [
        { key: "signaling_peak", status: "ok", used: 17 },
        { key: "recording_storage", status: "error", error: "<script>" },
      ],
      NOON
    );
    const { subject, html } = buildLimitsEmail(due, "https://iwan.example");
    expect(subject).toBe("Iwan Academy: 1 plan limit above 80%");
    expect(html).toContain("17 of 20 (85%)");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("https://iwan.example/en/dashboard/admin");
  });
});

describe("with a database", () => {
  let mongod: MongoMemoryServer;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });
  beforeEach(async () => {
    await LimitAlert.deleteMany({});
    await UsageCounter.deleteMany({});
  });

  describe("countUsage", () => {
    it("counts uses per Cairo day", async () => {
      await countUsage("gmail", NOON);
      await countUsage("gmail", NOON);
      await countUsage("gmail", LATE_EVENING);
      expect(await usageToday("gmail", NOON)).toBe(2);
      expect(await usageToday("gmail", LATE_EVENING)).toBe(1);
      expect(await usageToday("gemini", NOON)).toBe(0);
    });
  });

  describe("runLimitCheck", () => {
    const readings: LimitReading[] = [
      { key: "gmail_sends", status: "ok", used: 450 },
      { key: "gemini_requests", status: "ok", used: 3 },
    ];
    const deps = (sent: { subject: string }[], send?: () => Promise<void>) => ({
      read: async () => readings,
      send: send ?? (async (email: { subject: string }) => void sent.push(email)),
      adminEmail: "admin@example.com",
      appUrl: "https://iwan.example",
    });

    it("emails the admin once per limit and period", async () => {
      const sent: { subject: string }[] = [];
      expect(await runLimitCheck(NOON, deps(sent))).toEqual({ reported: ["gmail_sends:2026-12-03"] });
      expect(await runLimitCheck(NOON, deps(sent))).toEqual({ reported: [] });
      expect(sent).toHaveLength(1);
    });

    it("warns again on a new day for a daily limit", async () => {
      const sent: { subject: string }[] = [];
      await runLimitCheck(NOON, deps(sent));
      await runLimitCheck(LATE_EVENING, deps(sent));
      expect(sent).toHaveLength(2);
    });

    it("retries a warning whose email failed", async () => {
      // Recording the warning before the send would lose it for the whole period.
      const failing = deps([], async () => {
        throw new Error("smtp down");
      });
      await expect(runLimitCheck(NOON, failing)).rejects.toThrow("smtp down");
      const sent: { subject: string }[] = [];
      expect((await runLimitCheck(NOON, deps(sent))).reported).toEqual(["gmail_sends:2026-12-03"]);
    });
  });
});
