"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { BellRing, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface ReminderReport {
  sent: number;
  skipped: number;
  failed: number;
}

/**
 * Emails a payment reminder: to the students named, or to every student in
 * debt when `userIds` is left out. Reports how many went out; students
 * reminded within the last day are skipped by the server.
 */
export function PaymentReminderButton({
  userIds,
  label,
  disabled = false,
  onSent,
}: {
  userIds?: string[];
  label: string;
  disabled?: boolean;
  /** Called with the moment of sending when at least one email went out. */
  onSent: (at: string) => void;
}) {
  const t = useTranslations("admin");
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    try {
      const res = await fetch("/api/admin/payment-reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userIds ? { userIds } : {}),
      });
      if (!res.ok) throw new Error(`Payment reminder failed: ${res.status}`);
      const report: ReminderReport = await res.json();
      if (report.failed > 0) toast.error(t("reminder_failed", { n: report.failed }));
      if (report.sent > 0) {
        toast.success(t("reminder_sent", { n: report.sent }));
        onSent(new Date().toISOString());
      } else if (report.failed === 0) {
        toast.info(t("reminder_none"));
      }
    } catch (err) {
      console.error(err);
      toast.error(t("reminder_failed", { n: userIds?.length ?? 1 }));
    } finally {
      setSending(false);
    }
  }

  return (
    <Button size="sm" variant="outline" disabled={disabled || sending} onClick={() => void send()} className="h-auto gap-1.5 whitespace-normal">
      {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="h-3.5 w-3.5" />}
      {label}
    </Button>
  );
}
