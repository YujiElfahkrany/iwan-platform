"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { localPriceText, viewerCountry } from "@/lib/money";

interface ViewerCurrency {
  country: string | null;
  rates: Record<string, number>;
}

const Context = createContext<ViewerCurrency | null>(null);
const STORAGE_KEY = "iwan-viewer-currency";
/** A visit-long cache: the rates move once a day, the country never mid-visit. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

function readStored(): ViewerCurrency | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const { at, value } = JSON.parse(raw) as { at: number; value: ViewerCurrency };
    return Date.now() - at < MAX_AGE_MS ? value : null;
  } catch {
    return null;
  }
}

/**
 * Finds out once per visit which currency the visitor uses and the rates, for
 * every <Price> on the page. Until it knows, prices show in pounds only.
 */
export function ViewerCurrencyProvider({ children }: { children: React.ReactNode }) {
  const [value, setValue] = useState<ViewerCurrency | null>(null);

  useEffect(() => {
    let cancelled = false;
    const stored = readStored();
    const ready = stored
      ? Promise.resolve(stored)
      : fetch("/api/viewer-currency")
          .then(async (res) => {
            if (!res.ok) throw new Error(`viewer currency request failed: ${res.status}`);
            const data = (await res.json()) as { country: string | null; rates: Record<string, number> };
            const found = { country: viewerCountry(data.country, navigator.languages ?? []), rates: data.rates };
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ at: Date.now(), value: found }));
            return found;
          });
    ready
      .then((found) => {
        if (!cancelled) setValue(found);
      })
      // Prices still show in pounds; the bracket is a convenience.
      .catch((err) => console.error(err));
    return () => {
      cancelled = true;
    };
  }, []);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** "250 LE (≈ $5.16)": the platform price, with the visitor's currency once known. */
export function Price({ pounds, className }: { pounds: number; className?: string }) {
  const locale = useLocale();
  const viewer = useContext(Context);
  const local = viewer ? localPriceText(pounds, viewer.country, viewer.rates, locale) : null;
  return (
    <span className={className}>
      {/* Western digits like every other price on the site; left-to-right so
          a minus sign stays in front of the number in Arabic. */}
      <span dir="ltr">{pounds.toLocaleString("en-US", { maximumFractionDigits: 2 })} LE</span>
      {local && <span className="opacity-70 font-normal"> ({local})</span>}
    </span>
  );
}
