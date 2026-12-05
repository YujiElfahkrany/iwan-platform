// Payment reminders to students in debt (lib/paymentReminder.ts,
// lib/paymentReminderRules.ts). A mistake here emails students who owe
// nothing, floods a student on a double click, or shows the wrong amount.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { User } from "@/models/User";
import { paymentReminderEmail, sendPaymentReminders } from "@/lib/paymentReminder";
import { REMINDER_COOLDOWN_MS, remindedRecently } from "@/lib/paymentReminderRules";

const NOW = new Date("2026-12-05T10:00:00Z");
const APP = "https://example.test";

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
  await User.deleteMany({});
});

function makeUser(name: string, balance: number, extra: Record<string, unknown> = {}) {
  return User.create({ name, email: `${name.toLowerCase()}@example.com`, passwordHash: "x", role: "student", balance, ...extra });
}

function collector() {
  const sent: { to: string; html: string }[] = [];
  return { sent, send: async (mail: { to: string; html: string }) => void sent.push(mail) };
}

describe("remindedRecently", () => {
  it("is_false_for_a_student_never_reminded", () => {
    expect(remindedRecently(null, NOW)).toBe(false);
  });

  // The cooldown ends exactly a day later, the moment the server allows it again.
  it("is_true_within_a_day_and_false_from_a_day_on", () => {
    expect(remindedRecently(new Date(NOW.getTime() - REMINDER_COOLDOWN_MS + 1), NOW)).toBe(true);
    expect(remindedRecently(new Date(NOW.getTime() - REMINDER_COOLDOWN_MS), NOW)).toBe(false);
  });
});

describe("paymentReminderEmail", () => {
  it("shows_the_amount_owed_and_links_to_the_top_up_form_in_each_language", () => {
    const { html } = paymentReminderEmail({ studentName: "Amal", owed: 150, appUrl: APP });

    expect(html).toContain("150 LE");
    for (const locale of ["ar", "en", "ru"]) {
      expect(html).toContain(`${APP}/${locale}/dashboard/student?topup=1`);
    }
  });

  it("escapes_the_students_name", () => {
    const { html } = paymentReminderEmail({ studentName: "<b>Amal</b>", owed: 1, appUrl: APP });

    expect(html).not.toContain("<b>Amal</b>");
  });
});

describe("sendPaymentReminders", () => {
  it("emails_every_student_in_debt_when_none_are_named", async () => {
    await makeUser("Amal", -150);
    await makeUser("Sara", 20);
    const { sent, send } = collector();

    const report = await sendPaymentReminders(null, NOW, APP, send);

    expect(report).toEqual({ sent: 1, skipped: 0, failed: 0 });
    expect(sent.map((m) => m.to)).toEqual(["amal@example.com"]);
    expect(sent[0].html).toContain("150 LE");
  });

  // A balance can be topped up between the page load and the click.
  it("skips_a_named_student_who_no_longer_owes", async () => {
    const sara = await makeUser("Sara", 0);
    const { sent, send } = collector();

    const report = await sendPaymentReminders([sara._id.toString()], NOW, APP, send);

    expect(report).toEqual({ sent: 0, skipped: 1, failed: 0 });
    expect(sent).toEqual([]);
  });

  it("skips_a_student_reminded_within_the_day", async () => {
    const amal = await makeUser("Amal", -10, { paymentReminderSentAt: new Date(NOW.getTime() - 60_000) });
    const { send } = collector();

    const report = await sendPaymentReminders([amal._id.toString()], NOW, APP, send);

    expect(report.skipped).toBe(1);
  });

  // Two admins, or a double click: the second run finds the stamp and stops.
  it("sends_once_when_two_runs_overlap", async () => {
    const amal = await makeUser("Amal", -10);
    const { sent, send } = collector();

    await Promise.all([
      sendPaymentReminders([amal._id.toString()], NOW, APP, send),
      sendPaymentReminders([amal._id.toString()], NOW, APP, send),
    ]);

    expect(sent).toHaveLength(1);
  });

  it("stamps_the_reminder_time", async () => {
    const amal = await makeUser("Amal", -10);
    const { send } = collector();

    await sendPaymentReminders([amal._id.toString()], NOW, APP, send);

    expect((await User.findById(amal._id).lean<{ paymentReminderSentAt: Date }>())?.paymentReminderSentAt).toEqual(NOW);
  });

  // A failed send must not block the admin's retry for a day.
  it("gives_the_previous_stamp_back_when_the_email_fails", async () => {
    const earlier = new Date(NOW.getTime() - 2 * REMINDER_COOLDOWN_MS);
    const amal = await makeUser("Amal", -10, { paymentReminderSentAt: earlier });

    const report = await sendPaymentReminders([amal._id.toString()], NOW, APP, async () => {
      throw new Error("bounce");
    });

    expect(report).toEqual({ sent: 0, skipped: 0, failed: 1 });
    expect((await User.findById(amal._id).lean<{ paymentReminderSentAt: Date }>())?.paymentReminderSentAt).toEqual(earlier);
  });

  it("never_emails_a_teacher_with_a_negative_balance", async () => {
    const teacher = await makeUser("Huda", -10, { role: "teacher" });
    const { sent, send } = collector();

    await sendPaymentReminders([teacher._id.toString()], NOW, APP, send);

    expect(sent).toEqual([]);
  });
});
