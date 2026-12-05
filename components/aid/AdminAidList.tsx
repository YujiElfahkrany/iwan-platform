"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LocalDate } from "@/components/LocalDate";
import { Price } from "@/components/money/ViewerCurrency";
import { fetchJson } from "@/components/exam/fetchJson";
import { MAX_DECISION_NOTE_LENGTH, type NewAidApplication } from "@/lib/financialAid";

export interface AidRow {
  id: string;
  status: "pending" | "approved" | "rejected";
  requestedAmount: number;
  createdAt: string;
  studentName: string;
  studentEmail: string;
}

type Detail = Omit<NewAidApplication, "documents"> & {
  _id: string;
  status: AidRow["status"];
  creditAmount?: number;
  decisionNote?: string;
  student: { name: string; email: string; balance: number };
  documents: { kind: "certificate" | "income"; name: string; size: number; url: string }[];
};

/** Every application, open ones first; "Review" opens one with its papers. */
export function AdminAidList({ rows: initial }: { rows: AidRow[] }) {
  const t = useTranslations("financial_aid");
  const locale = useLocale();
  const [rows, setRows] = useState(initial);
  const [openId, setOpenId] = useState<string | null>(null);
  const close = useCallback(() => setOpenId(null), []);

  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{t("admin_none")}</p>;

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-2 text-start font-medium">{t("student")}</th>
              <th className="py-2 text-start font-medium">{t("requested")}</th>
              <th className="py-2 text-start font-medium">{t("sent_on")}</th>
              <th className="py-2 text-start font-medium">{t("status")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="py-3">
                  <p className="font-medium break-words">{r.studentName}</p>
                  <p className="text-xs text-muted-foreground break-all">{r.studentEmail}</p>
                </td>
                <td className="py-3"><Price pounds={r.requestedAmount} /></td>
                <td className="py-3"><LocalDate iso={r.createdAt} locale={locale} /></td>
                <td className="py-3"><Badge variant={r.status === "pending" ? "secondary" : "outline"}>{t(`status_${r.status}`)}</Badge></td>
                <td className="py-3 text-end">
                  <Button size="sm" variant={r.status === "pending" ? "default" : "outline"} onClick={() => setOpenId(r.id)}>{t("review")}</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {openId && (
        <AidReviewDialog
          id={openId}
          onClose={close}
          onDecided={(status) => {
            setRows((list) => list.map((r) => (r.id === openId ? { ...r, status } : r)));
            setOpenId(null);
          }}
        />
      )}
    </>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd dir="auto" className="whitespace-pre-wrap break-words">{children}</dd>
    </div>
  );
}

function AidReviewDialog({ id, onClose, onDecided }: { id: string; onClose: () => void; onDecided: (status: AidRow["status"]) => void }) {
  const t = useTranslations("financial_aid");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [credit, setCredit] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // The document links inside expire after a few minutes, so the detail is
  // fetched each time the dialog opens rather than kept.
  useEffect(() => {
    let cancelled = false;
    fetchJson<Detail>(`/api/admin/financial-aid/${id}`)
      .then((d) => {
        if (cancelled) return;
        setDetail(d);
        setCredit(String(d.requestedAmount));
      })
      .catch((err) => {
        console.error(err);
        if (cancelled) return;
        toast.error(t("load_failed"));
        onClose();
      });
    return () => {
      cancelled = true;
    };
  }, [id, t, onClose]);

  async function decide(action: "approve" | "reject") {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/financial-aid/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note, creditAmount: action === "approve" ? Number(credit) : undefined }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? t("decide_failed"));
      toast.success(action === "approve" ? t("approved_toast") : t("rejected_toast"));
      if (data?.emailed === false) toast.warning(t("not_emailed"));
      onDecided(action === "approve" ? "approved" : "rejected");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("decide_failed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="break-words">{detail ? detail.student.name : t("review")}</DialogTitle>
        </DialogHeader>
        {!detail ? (
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
        ) : (
          <div className="space-y-5 text-sm">
            <dl className="grid gap-3 sm:grid-cols-2">
              <Fact label={t("email")}>{detail.student.email}</Fact>
              <Fact label={t("balance")}><Price pounds={detail.student.balance} /></Fact>
              <Fact label={t("country")}>{[detail.country, detail.city].filter(Boolean).join(", ")}</Fact>
              <Fact label={t("education_level")}>{t(`education_${detail.educationLevel}`)}{detail.institution ? ` · ${detail.institution}` : ""}</Fact>
              <Fact label={t("is_minor_short")}>{detail.isMinor ? t("yes") : t("no")}</Fact>
              <Fact label={t("weekly_hours")}>{detail.weeklyHours}</Fact>
              <Fact label={t("employment")}>{t(`employment_${detail.employmentStatus}`)}</Fact>
              <Fact label={t("household_size")}>{detail.householdSize}</Fact>
              <Fact label={t("monthly_income")}><span dir="ltr">{detail.monthlyIncome.toLocaleString("en-US")} {detail.incomeCurrency}</span></Fact>
              <Fact label={t("requested")}><Price pounds={detail.requestedAmount} /></Fact>
            </dl>
            <dl className="space-y-3">
              <Fact label={t("previous_study")}>{detail.previousStudy}</Fact>
              <Fact label={t("goals")}>{detail.goals}</Fact>
            </dl>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">{t("documents")}</p>
              <ul className="space-y-1">
                {detail.documents.map((doc) => (
                  <li key={doc.url}>
                    <a href={doc.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-burgundy hover:underline">
                      <Download className="h-4 w-4 shrink-0" />
                      <span>{t(doc.kind === "certificate" ? "certificate" : "income_proof")}:</span>
                      <span className="break-all">{doc.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">{t("documents_expire")}</p>
            </div>
            {detail.status === "pending" ? (
              <div className="space-y-3 border-t pt-4">
                <div className="space-y-1 max-w-48">
                  <Label htmlFor="aid-credit">{t("credit_amount")}</Label>
                  <Input id="aid-credit" type="number" min={1} step="any" value={credit} onChange={(e) => setCredit(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="aid-note">{t("decision_note")}</Label>
                  <Textarea id="aid-note" rows={3} maxLength={MAX_DECISION_NOTE_LENGTH} value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" disabled={saving} onClick={() => void decide("reject")}>{t("reject")}</Button>
                  <Button disabled={saving} onClick={() => void decide("approve")}>
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {t("approve")}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-1 border-t pt-4">
                <Badge variant="outline">{t(`status_${detail.status}`)}</Badge>
                {detail.creditAmount !== undefined && <p>{t("credited")}: <Price pounds={detail.creditAmount} /></p>}
                {detail.decisionNote && <p dir="auto" className="whitespace-pre-wrap break-words">{detail.decisionNote}</p>}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
