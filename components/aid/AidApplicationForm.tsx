"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FIELD } from "@/components/work/SetWorkFields";
import { AidDocumentPicker } from "@/components/aid/AidDocumentPicker";
import {
  EDUCATION_LEVELS,
  EMPLOYMENT_STATUSES,
  MAX_HOUSEHOLD_SIZE,
  MAX_SHORT_TEXT_LENGTH,
  MAX_TEXT_LENGTH,
  MAX_WEEKLY_HOURS,
  MIN_GOALS_LENGTH,
  MIN_PREVIOUS_STUDY_LENGTH,
  type AidDocument,
} from "@/lib/financialAid";

const EMPTY = {
  country: "",
  city: "",
  educationLevel: "",
  institution: "",
  previousStudy: "",
  goals: "",
  weeklyHours: "",
  employmentStatus: "",
  householdSize: "",
  monthlyIncome: "",
  incomeCurrency: "EGP",
  requestedAmount: "",
};
type Fields = typeof EMPTY;

/** Turns a number field into a number, or null so the server names the empty field. */
function num(value: string): number | null {
  return value.trim() === "" ? null : Number(value);
}

/** A student's financial aid application: who they are, what they studied,
 *  why they want to learn, their household's means, and the papers proving it. */
export function AidApplicationForm({ onSent }: { onSent: () => void }) {
  const t = useTranslations("financial_aid");
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [certificates, setCertificates] = useState<AidDocument[]>([]);
  const [incomeProofs, setIncomeProofs] = useState<AidDocument[]>([]);
  const [isMinor, setIsMinor] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [declaration, setDeclaration] = useState(false);
  const [sending, setSending] = useState(false);

  const set = (key: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSending(true);
    try {
      const res = await fetch("/api/financial-aid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...fields,
          weeklyHours: num(fields.weeklyHours),
          householdSize: num(fields.householdSize),
          monthlyIncome: num(fields.monthlyIncome),
          requestedAmount: num(fields.requestedAmount),
          isMinor,
          guardianConsent,
          declaration,
          documents: [...certificates, ...incomeProofs],
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error ?? t("send_failed"));
        return;
      }
      toast.success(t("sent"));
      onSent();
    } catch (err) {
      console.error(err);
      toast.error(t("send_failed"));
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-heading text-lg">{t("section_about")}</legend>
        <div className="space-y-1">
          <Label htmlFor="aid-country">{t("country")}</Label>
          <Input id="aid-country" required maxLength={MAX_SHORT_TEXT_LENGTH} value={fields.country} onChange={set("country")} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="aid-city">{t("city")}</Label>
          <Input id="aid-city" maxLength={MAX_SHORT_TEXT_LENGTH} value={fields.city} onChange={set("city")} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="aid-education">{t("education_level")}</Label>
          <select id="aid-education" required className={FIELD} value={fields.educationLevel} onChange={set("educationLevel")}>
            <option value="" disabled>{t("choose")}</option>
            {EDUCATION_LEVELS.map((level) => <option key={level} value={level}>{t(`education_${level}`)}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="aid-institution">{t("institution")}</Label>
          <Input id="aid-institution" maxLength={MAX_SHORT_TEXT_LENGTH} value={fields.institution} onChange={set("institution")} />
        </div>
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <Checkbox className="mt-0.5" checked={isMinor} onCheckedChange={(v) => setIsMinor(v === true)} />
          <span>{t("is_minor")}</span>
        </label>
        {isMinor && (
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <Checkbox className="mt-0.5" checked={guardianConsent} onCheckedChange={(v) => setGuardianConsent(v === true)} />
            <span>{t("guardian_consent")}</span>
          </label>
        )}
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 font-heading text-lg">{t("section_study")}</legend>
        <div className="space-y-1">
          <Label htmlFor="aid-previous">{t("previous_study")}</Label>
          <Textarea id="aid-previous" rows={3} required minLength={MIN_PREVIOUS_STUDY_LENGTH} maxLength={MAX_TEXT_LENGTH} value={fields.previousStudy} onChange={set("previousStudy")} />
          <p className="text-xs text-muted-foreground">{t("previous_study_hint")}</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="aid-goals">{t("goals")}</Label>
          <Textarea id="aid-goals" rows={5} required minLength={MIN_GOALS_LENGTH} maxLength={MAX_TEXT_LENGTH} value={fields.goals} onChange={set("goals")} />
          <p className="text-xs text-muted-foreground">{t("goals_hint", { min: MIN_GOALS_LENGTH, n: fields.goals.trim().length })}</p>
        </div>
        <div className="space-y-1 max-w-48">
          <Label htmlFor="aid-hours">{t("weekly_hours")}</Label>
          <Input id="aid-hours" type="number" required min={1} max={MAX_WEEKLY_HOURS} value={fields.weeklyHours} onChange={set("weeklyHours")} />
        </div>
        <AidDocumentPicker kind="certificate" label={t("certificates")} hint={t("certificates_hint")} documents={certificates} onChange={setCertificates} />
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-heading text-lg">{t("section_means")}</legend>
        <div className="space-y-1">
          <Label htmlFor="aid-employment">{t("employment")}</Label>
          <select id="aid-employment" required className={FIELD} value={fields.employmentStatus} onChange={set("employmentStatus")}>
            <option value="" disabled>{t("choose")}</option>
            {EMPLOYMENT_STATUSES.map((s) => <option key={s} value={s}>{t(`employment_${s}`)}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="aid-household">{t("household_size")}</Label>
          <Input id="aid-household" type="number" required min={1} max={MAX_HOUSEHOLD_SIZE} value={fields.householdSize} onChange={set("householdSize")} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="aid-income">{t("monthly_income")}</Label>
          <Input id="aid-income" type="number" required min={0} step="any" value={fields.monthlyIncome} onChange={set("monthlyIncome")} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="aid-currency">{t("income_currency")}</Label>
          <Input id="aid-currency" required maxLength={3} dir="ltr" className="uppercase" value={fields.incomeCurrency} onChange={set("incomeCurrency")} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="aid-requested">{t("requested_amount")}</Label>
          <Input id="aid-requested" type="number" required min={1} step="any" value={fields.requestedAmount} onChange={set("requestedAmount")} />
        </div>
        <div className="sm:col-span-2">
          <AidDocumentPicker kind="income" label={t("income_proofs")} hint={t("income_proofs_hint")} documents={incomeProofs} onChange={setIncomeProofs} />
        </div>
      </fieldset>

      <label className="flex items-start gap-2 text-sm">
        <Checkbox className="mt-0.5" checked={declaration} onCheckedChange={(v) => setDeclaration(v === true)} />
        <span>{t("declaration")}</span>
      </label>
      <p className="text-xs text-muted-foreground">{t("privacy_note")}</p>

      <div className="flex justify-end border-t pt-3">
        <Button type="submit" disabled={sending || !declaration || (isMinor && !guardianConsent)}>
          {sending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("send")}
        </Button>
      </div>
    </form>
  );
}
