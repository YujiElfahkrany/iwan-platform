"use client";

import { Fragment, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { AddBalanceForm } from "./AddBalanceForm";
import { DeleteButton } from "./DeleteButton";
import { ApprovalActions } from "./ApprovalActions";
import { PaymentReminderButton } from "./PaymentReminderButton";
import { LocalDate } from "@/components/LocalDate";
import { remindedRecently } from "@/lib/paymentReminderRules";

interface Student {
  id: string;
  name: string;
  email: string;
  balance: number;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  /** When the student was last emailed about a negative balance, if ever. */
  paymentReminderSentAt: string | null;
  /** Absent where the table is fed without the signup profile. */
  details?: StudentDetails;
}

interface StudentDetails {
  phone: string | null;
  gender: "male" | "female" | null;
  age: number | null;
  learningLevel: "beginner" | "intermediate" | "advanced" | null;
  subjects: string[];
  languages: string[];
  timezone: string | null;
  goals: string;
  learningHistory: string;
}

const COLUMN_COUNT = 6;

export function StudentsBalanceTable({
  students: initial,
  renderedAt,
  onRefresh,
}: {
  students: Student[];
  /** The server's clock when the page was built, for the once-a-day reminder rule. */
  renderedAt: string;
  onRefresh?: () => void;
}) {
  const t = useTranslations("admin");
  const tForm = useTranslations("student_form");
  const [students, setStudents] = useState(initial);
  const [balances, setBalances] = useState<Record<string, number>>(
    Object.fromEntries(initial.map((s) => [s.id, s.balance]))
  );
  const [remindedAt, setRemindedAt] = useState<Record<string, string | null>>(
    Object.fromEntries(initial.map((s) => [s.id, s.paymentReminderSentAt]))
  );
  const now = new Date(renderedAt);
  const inDebt = students.filter((s) => balances[s.id] < 0);
  // The ones the server would email now: in debt and not reminded within the day.
  const remindable = inDebt.filter((s) => !remindedRecently(remindedAt[s.id], now));

  function markReminded(ids: string[], at: string) {
    setRemindedAt((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, at])) }));
  }

  function removeStudent(id: string) {
    setStudents((prev) => prev.filter((s) => s.id !== id));
    if (onRefresh) onRefresh();
  }

  function updateStatus(id: string, status: "approved" | "rejected") {
    setStudents((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
  }

  const statusBadge = (status: Student["status"]) => {
    if (status === "pending") return <Badge className="bg-amber-100 text-amber-800 border-0">{t("status_pending")}</Badge>;
    if (status === "rejected") return <Badge variant="destructive">{t("status_rejected")}</Badge>;
    return <Badge className="bg-green-100 text-green-800 border-0">{t("status_approved")}</Badge>;
  };

  return (
    <div className="overflow-x-auto">
      {inDebt.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{t("in_debt_count", { n: inDebt.length })}</p>
          <PaymentReminderButton
            label={t("remind_all_in_debt", { n: remindable.length })}
            disabled={remindable.length === 0}
            onSent={(at) => markReminded(remindable.map((s) => s.id), at)}
          />
        </div>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-muted-foreground">
            <th className="text-start py-2 font-medium">{t("name")}</th>
            <th className="text-start py-2 font-medium">{t("email")}</th>
            <th className="text-start py-2 font-medium">{t("status_col")}</th>
            <th className="text-start py-2 font-medium">{t("joined")}</th>
            <th className="text-start py-2 font-medium">{t("balance_col")}</th>
            <th className="text-start py-2 font-medium">{t("actions_col")}</th>
          </tr>
        </thead>
        <tbody>
          {students.length === 0 ? (
            <tr><td colSpan={COLUMN_COUNT} className="py-8 text-center text-muted-foreground">{t("no_students")}</td></tr>
          ) : students.map((s) => (
            <Fragment key={s.id}>
            <tr className={`hover:bg-muted/30 ${s.details ? "" : "border-b last:border-0"}`}>
              <td className="py-3 font-medium">{s.name}</td>
              <td className="py-3 text-muted-foreground">{s.email}</td>
              <td className="py-3">{statusBadge(s.status)}</td>
              <td className="py-3 text-muted-foreground">{s.createdAt}</td>
              <td className="py-3">
                <AddBalanceForm
                  userId={s.id}
                  userName={s.name}
                  currentBalance={balances[s.id]}
                  onSuccess={(newBal) => setBalances((prev) => ({ ...prev, [s.id]: newBal }))}
                />
              </td>
              <td className="py-3">
                <div className="flex items-center gap-1.5">
                  {s.status === "pending" && (
                    <ApprovalActions id={s.id} onUpdated={(status) => updateStatus(s.id, status)} />
                  )}
                  {balances[s.id] < 0 && (
                    <div className="flex flex-col items-start gap-0.5">
                      <PaymentReminderButton
                        userIds={[s.id]}
                        label={t("remind_payment")}
                        disabled={remindedRecently(remindedAt[s.id], now)}
                        onSent={(at) => markReminded([s.id], at)}
                      />
                      {remindedAt[s.id] && (
                        <span className="text-xs text-muted-foreground">
                          {t("reminded_on")} <LocalDate iso={remindedAt[s.id]!} />
                        </span>
                      )}
                    </div>
                  )}
                  <DeleteButton type="user" id={s.id} onDeleted={() => removeStudent(s.id)} confirmLabel={t("confirm_delete")} />
                </div>
              </td>
            </tr>
            {s.details && (
              <tr className="border-b last:border-0">
                <td colSpan={COLUMN_COUNT} className="pb-3">
                  <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                    {[
                      [tForm("phone"), s.details.phone],
                      [t("gender"), s.details.gender ? tForm(s.details.gender) : null],
                      [tForm("age"), s.details.age],
                      [tForm("level"), s.details.learningLevel ? tForm(s.details.learningLevel) : null],
                      [tForm("subjects"), s.details.subjects.join(", ")],
                      [tForm("languages"), s.details.languages.join(", ")],
                      [tForm("timezone"), s.details.timezone],
                      [tForm("goals"), s.details.goals],
                      [tForm("history"), s.details.learningHistory],
                    ].map(([label, value]) => (
                      <div key={String(label)} className="min-w-0">
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd dir="auto" className="break-words whitespace-pre-wrap">{value || "–"}</dd>
                      </div>
                    ))}
                  </dl>
                </td>
              </tr>
            )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
