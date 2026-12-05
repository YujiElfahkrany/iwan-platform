"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usdPriceText } from "@/lib/money";

/** Units of each currency per one yen. */
type Rates = Record<string, number>;

const Context = createContext<Rates | null>(null);
const STORAGE_KEY = "iwan-price-rates";
/** A visit-long cache: the rates move once a day. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

function readStored(): Rates | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const { at, value } = JSON.parse(raw) as { at: number; value: Rates };
    return Date.now() - at < MAX_AGE_MS ? value : null;
  } catch {
    return null;
  }
}

/**
 * Fetches the exchange rates once per visit for every <Price> on the page.
 * Until they arrive, prices show in pounds only.
 */
export function ViewerCurrencyProvider({ children }: { children: React.ReactNode }) {
  const [value, setValue] = useState<Rates | null>(null);

  useEffect(() => {
    let cancelled = false;
    const stored = readStored();
    const ready = stored
      ? Promise.resolve(stored)
      : fetch("/api/viewer-currency")
          .then(async (res) => {
            if (!res.ok) throw new Error(`viewer currency request failed: ${res.status}`);
            const found = ((await res.json()) as { rates: Rates }).rates;
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ at: Date.now(), value: found }));
            return found;
          });
    ready
      .then((found) => {
        if (!cancelled) setValue(found);
      })
      // Prices still show in pounds, the currency they are charged in.
      .catch((err) => console.error(err));
    return () => {
      cancelled = true;
    };
  }, []);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** "$5.16 (250 LE)": dollars first once the rates are known, then the pounds charged. */
export function Price({ pounds, className }: { pounds: number; className?: string }) {
  const rates = useContext(Context);
  const usd = usdPriceText(pounds, rates);
  // Left-to-right so a minus sign stays in front of the number in Arabic.
  const le = <span dir="ltr">{pounds.toLocaleString("en-US", { maximumFractionDigits: 2 })} LE</span>;
  if (!usd) return <span className={className}>{le}</span>;
  return (
    <span className={className}>
      <span dir="ltr">{usd}</span>
      <span className="opacity-70 font-normal"> ({le})</span>
    </span>
  );
}
