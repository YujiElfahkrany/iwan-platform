"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CreditCard, ExternalLink, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { toJpy, type JpyRates } from "@/lib/fx";

/** The platform's card and Apple Pay payment page. It takes yen only. */
const CARD_PAYMENT_URL = "https://revolut.me/yuujivd8z";
const WALLET_CURRENCY = "EGP";

/**
 * Card / Apple Pay option of the top-up: the payment page accepts only yen, so
 * opening it shows a small converter from the student's amount to yen first.
 */
export function CardPaymentConverter({ walletAmount }: { walletAmount: string }) {
  const t = useTranslations("topup");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(WALLET_CURRENCY);
  const [rates, setRates] = useState<JpyRates | null>(null);
  const [failed, setFailed] = useState(false);

  const loading = open && rates === null && !failed;
  useEffect(() => {
    if (!loading) return;
    let cancelled = false;
    fetch("/api/fx")
      .then(async (res) => {
        if (!res.ok) throw new Error(`exchange rates request failed: ${res.status}`);
        const data = (await res.json()) as JpyRates;
        if (!cancelled) setRates(data);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [loading]);

  const names = useMemo(() => new Intl.DisplayNames([locale], { type: "currency" }), [locale]);
  const currencies = useMemo(
    () =>
      rates
        ? Object.keys(rates.rates).sort((a, b) =>
            a === WALLET_CURRENCY ? -1 : b === WALLET_CURRENCY ? 1 : a.localeCompare(b)
          )
        : [],
    [rates]
  );
  const yen = rates ? toJpy(Number(amount), currency, rates.rates) : null;

  function toggle() {
    // Start from the amount typed for the top-up, in the wallet's currency.
    if (!open && amount === "") setAmount(walletAmount);
    if (!open) setFailed(false);
    setOpen(!open);
  }

  return (
    <div className="rounded-lg border border-burgundy/30">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-3 text-start text-sm font-medium text-burgundy-deep dark:text-foreground"
      >
        <CreditCard className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 break-words">{t("card_option")}</span>
      </button>

      {open && (
        <div className="space-y-3 border-t border-burgundy/20 px-4 py-3 text-sm">
          <p className="break-words leading-relaxed text-ink-soft dark:text-muted-foreground">{t("card_jpy_only")}</p>

          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : failed || !rates ? (
            <p className="break-words text-destructive">{t("rates_unavailable")}</p>
          ) : (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  aria-label={t("convert_amount")}
                  className="min-w-0 flex-1"
                />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  aria-label={t("convert_currency")}
                  className="w-40 shrink-0 rounded-md border border-input bg-background px-2 text-sm"
                >
                  {currencies.map((code) => (
                    <option key={code} value={code}>
                      {code} · {names.of(code) ?? code}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-base font-semibold text-burgundy-deep dark:text-foreground">
                {yen === null ? "—" : t("convert_result", { amount: yen.toLocaleString(locale) })}
              </p>
              <p className="break-words text-xs text-muted-foreground">
                {t("rates_note", { date: rates.updatedAt })}{" "}
                <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="underline">
                  {t("rates_credit")}
                </a>
              </p>
            </div>
          )}

          <a
            href={CARD_PAYMENT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md bg-burgundy px-3 py-2 text-sm font-medium text-white hover:bg-burgundy-deep"
          >
            {t("card_open")}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <p className="break-words text-xs leading-relaxed text-muted-foreground">{t("card_then_upload")}</p>
        </div>
      )}
    </div>
  );
}
