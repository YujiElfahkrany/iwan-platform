// The email a student gets when an admin decides their financial aid application.
import { escapeHtml, multilingualEmail } from "@/lib/email";
import type { AidDecision } from "@/lib/financialAid";

/** Approval names the pounds credited and links to the classes; rejection
 *  carries the admin's note, if any, and says a new application is welcome. */
export function aidDecisionEmail(facts: { studentName: string; decision: AidDecision; appUrl: string }): {
  subject: string;
  html: string;
} {
  const name = escapeHtml(facts.studentName);
  const { decision } = facts;
  const note = decision.note ? `<p>${escapeHtml(decision.note)}</p>` : "";
  const classes = (locale: string) => `${facts.appUrl}/${locale}/dashboard/student/classes`;
  const apply = (locale: string) => `${facts.appUrl}/${locale}/dashboard/student/financial-aid`;

  if (decision.action === "approve") {
    const amount = decision.creditAmount.toLocaleString("en-US", { maximumFractionDigits: 2 });
    return multilingualEmail({
      suffix: "Iwan Academy",
      ar: {
        subject: "تمت الموافقة على طلب المساعدة المالية",
        body: `<h2>تمت الموافقة على طلبك</h2><p>مرحباً ${name}،</p><p>أضفنا <strong>${amount} جنيه</strong> إلى رصيدك.</p>${note}<p><a href="${classes("ar")}">تصفح الحلقات</a></p>`,
      },
      en: {
        subject: "Financial aid approved",
        body: `<h2>Your application was approved</h2><p>Hi ${name},</p><p>We added <strong>${amount} LE</strong> to your balance.</p>${note}<p><a href="${classes("en")}">Browse classes</a></p>`,
      },
      ru: {
        subject: "Финансовая помощь одобрена",
        body: `<h2>Ваша заявка одобрена</h2><p>Здравствуйте, ${name}!</p><p>Мы зачислили <strong>${amount} LE</strong> на ваш баланс.</p>${note}<p><a href="${classes("ru")}">Выбрать занятия</a></p>`,
      },
    });
  }
  return multilingualEmail({
    suffix: "Iwan Academy",
    ar: {
      subject: "بخصوص طلب المساعدة المالية",
      body: `<h2>لم نتمكن من الموافقة على طلبك هذه المرة</h2><p>مرحباً ${name}،</p>${note}<p><a href="${apply("ar")}">يمكنك تقديم طلب جديد</a></p>`,
    },
    en: {
      subject: "About your financial aid application",
      body: `<h2>We could not approve your application this time</h2><p>Hi ${name},</p>${note}<p><a href="${apply("en")}">You are welcome to apply again</a></p>`,
    },
    ru: {
      subject: "О вашей заявке на финансовую помощь",
      body: `<h2>В этот раз мы не смогли одобрить заявку</h2><p>Здравствуйте, ${name}!</p>${note}<p><a href="${apply("ru")}">Вы можете подать новую заявку</a></p>`,
    },
  });
}
