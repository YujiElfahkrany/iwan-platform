"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LocalDate } from "@/components/LocalDate";
import { Price } from "@/components/money/ViewerCurrency";
import { fetchJson } from "@/components/exam/fetchJson";
import { AidApplicationForm } from "@/components/aid/AidApplicationForm";

interface MyApplication {
  id: string;
  status: "pending" | "approved" | "rejected";
  requestedAmount: number;
  creditAmount: number | null;
  decisionNote: string;
  createdAt: string;
}

/** The student's financial aid tab: the form, or the open application's
 *  status, with earlier decisions beneath. */
export default function StudentFinancialAidPage() {
  const t = useTranslations("financial_aid");
  const locale = useLocale();
  const [apps, setApps] = useState<MyApplication[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    fetchJson<MyApplication[]>("/api/financial-aid")
      .then(setApps)
      .catch((err) => {
        console.error(err);
        setFailed(true);
      });
  }, []);

  useEffect(load, [load]);

  if (failed) return <p className="text-sm text-destructive">{t("load_failed")}</p>;
  if (apps === null) return <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />;
  const pending = apps.some((a) => a.status === "pending");

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("intro")}</p>
      </div>
      {pending ? (
        <Card><CardContent className="pt-6 text-sm">{t("pending_message")}</CardContent></Card>
      ) : (
        <Card>
          <CardHeader><CardTitle className="text-base">{t("form_title")}</CardTitle></CardHeader>
          <CardContent><AidApplicationForm onSent={load} /></CardContent>
        </Card>
      )}
      {apps.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-heading text-lg">{t("history")}</h2>
          {apps.map((a) => (
            <Card key={a.id}>
              <CardContent className="space-y-1 pt-6 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <LocalDate iso={a.createdAt} locale={locale} />
                  <Badge variant={a.status === "approved" ? "default" : a.status === "rejected" ? "outline" : "secondary"}>{t(`status_${a.status}`)}</Badge>
                </div>
                <p>{t("requested")}: <Price pounds={a.requestedAmount} /></p>
                {a.creditAmount !== null && <p>{t("credited")}: <Price pounds={a.creditAmount} /></p>}
                {a.decisionNote && <p dir="auto" className="whitespace-pre-wrap break-words text-muted-foreground">{a.decisionNote}</p>}
              </CardContent>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
