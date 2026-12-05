// The admin's "you owe us" email to students whose balance went below zero
// (enrolled now, paying later). A student is reminded at most once a day, so
// a double click or two admins at once do not flood their inbox.
import mongoose from "mongoose";
import { escapeHtml, multilingualEmail } from "@/lib/email";
import { User } from "@/models/User";
import { REMINDER_COOLDOWN_MS } from "@/lib/paymentReminderRules";

/** Tells a student how much they owe, with a link that opens the top-up form. */
export function paymentReminderEmail(facts: { studentName: string; owed: number; appUrl: string }): {
  subject: string;
  html: string;
} {
  const name = escapeHtml(facts.studentName);
  const owed = facts.owed.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const link = (locale: string) => `${facts.appUrl}/${locale}/dashboard/student?topup=1`;

  return multilingualEmail({
    suffix: "Iwan Academy",
    ar: {
      subject: "تذكير بمبلغ مستحق",
      body: `
        <h2>تذكير بمبلغ مستحق</h2>
        <p>مرحباً ${name}،</p>
        <p>رصيدك أقل من الصفر. المبلغ المستحق: <strong>${owed} جنيه</strong>.</p>
        <p><a href="${link("ar")}">اشحن رصيدك الآن</a></p>
      `,
    },
    en: {
      subject: "Payment due",
      body: `
        <h2>Payment due</h2>
        <p>Hi ${name},</p>
        <p>Your balance is below zero. Amount due: <strong>${owed} LE</strong>.</p>
        <p><a href="${link("en")}">Top up your balance</a></p>
      `,
    },
    ru: {
      subject: "Напоминание об оплате",
      body: `
        <h2>Напоминание об оплате</h2>
        <p>Здравствуйте, ${name}!</p>
        <p>Ваш баланс ниже нуля. К оплате: <strong>${owed} LE</strong>.</p>
        <p><a href="${link("ru")}">Пополнить баланс</a></p>
      `,
    },
  });
}

export interface ReminderReport {
  sent: number;
  /** Students who owe nothing, are not students, or were reminded within the day. */
  skipped: number;
  failed: number;
}

/**
 * Emails each named student (every student in debt when `userIds` is null).
 * A student is claimed before the email goes out, by stamping the reminder
 * time only if they still owe and were not reminded within the cooldown, so
 * two runs at once can never both send. A failed send gives the stamp back,
 * so the admin can try again at once.
 */
export async function sendPaymentReminders(
  userIds: readonly string[] | null,
  now: Date,
  appUrl: string,
  send: (mail: { to: string; subject: string; html: string }) => Promise<void>,
): Promise<ReminderReport> {
  const due = { role: "student", balance: { $lt: 0 } };
  const ids = userIds
    ? userIds.filter((id) => mongoose.Types.ObjectId.isValid(id)).map((id) => new mongoose.Types.ObjectId(id))
    : (await User.find(due, { _id: 1 }).lean<{ _id: mongoose.Types.ObjectId }[]>()).map((u) => u._id);

  const report: ReminderReport = { sent: 0, skipped: (userIds?.length ?? ids.length) - ids.length, failed: 0 };
  const cutoff = new Date(now.getTime() - REMINDER_COOLDOWN_MS);

  for (const _id of ids) {
    const before = await User.findOneAndUpdate(
      {
        _id,
        ...due,
        $or: [{ paymentReminderSentAt: { $exists: false } }, { paymentReminderSentAt: { $lte: cutoff } }],
      },
      { $set: { paymentReminderSentAt: now } },
    )
      .select("name email balance paymentReminderSentAt")
      .lean<{ name: string; email: string; balance: number; paymentReminderSentAt?: Date } | null>();
    if (!before) {
      report.skipped += 1;
      continue;
    }
    try {
      await send({ to: before.email, ...paymentReminderEmail({ studentName: before.name, owed: -before.balance, appUrl }) });
      report.sent += 1;
    } catch (err) {
      console.error(`Payment reminder to ${_id} failed:`, err);
      await User.updateOne(
        { _id, paymentReminderSentAt: now },
        before.paymentReminderSentAt
          ? { $set: { paymentReminderSentAt: before.paymentReminderSentAt } }
          : { $unset: { paymentReminderSentAt: "" } },
      );
      report.failed += 1;
    }
  }
  return report;
}
