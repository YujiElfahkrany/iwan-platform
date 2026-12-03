// Converting a top-up into yen for the card payment, which only accepts JPY.
// Rates come from ExchangeRate-API's free feed with yen as the base: each
// rate says how many units of a currency one yen buys.

export const FX_FEED_URL = "https://open.er-api.com/v6/latest/JPY";
/** The feed updates once a day; half a day keeps it fresh without hammering it. */
export const FX_CACHE_SECONDS = 12 * 60 * 60;

export interface JpyRates {
  /** Units of each currency per 1 JPY. */
  rates: Record<string, number>;
  updatedAt: string;
}

/** Reads the feed's answer; null for anything that is not a usable rate table. */
export function parseJpyRates(raw: unknown): JpyRates | null {
  if (typeof raw !== "object" || raw === null) return null;
  const data = raw as { result?: unknown; base_code?: unknown; rates?: unknown; time_last_update_utc?: unknown };
  if (data.result !== "success" || data.base_code !== "JPY") return null;
  if (typeof data.rates !== "object" || data.rates === null) return null;
  const rates: Record<string, number> = {};
  for (const [code, value] of Object.entries(data.rates)) {
    if (/^[A-Z]{3}$/.test(code) && typeof value === "number" && Number.isFinite(value) && value > 0) {
      rates[code] = value;
    }
  }
  if (!rates.EGP) return null;
  return { rates, updatedAt: typeof data.time_last_update_utc === "string" ? data.time_last_update_utc : "" };
}

/**
 * Yen to pay for `amount` of `currency`: amount ÷ (units per yen), rounded up
 * to a whole yen (yen has no smaller unit) so the payment never falls short.
 * Null for an unknown currency or an amount that is not a positive number.
 */
export function toJpy(amount: number, currency: string, rates: Record<string, number>): number | null {
  const perYen = rates[currency];
  if (!perYen || !Number.isFinite(amount) || amount <= 0) return null;
  return Math.ceil(amount / perYen);
}
