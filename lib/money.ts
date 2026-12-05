// Platform prices are stored and charged in Egyptian pounds, but shown in US
// dollars first, with the pounds in brackets. Rates are the same daily table
// the top-up uses, which counts every currency per one yen, so pounds convert
// through it:
//   dollars = pounds × (dollars per yen) ÷ (pounds per yen)

export const PLATFORM_CURRENCY = "EGP";
export const DISPLAY_CURRENCY = "USD";

const USD_FORMAT = new Intl.NumberFormat("en-US", { style: "currency", currency: DISPLAY_CURRENCY, maximumFractionDigits: 2, minimumFractionDigits: 0 });
const USD_WHOLE = new Intl.NumberFormat("en-US", { style: "currency", currency: DISPLAY_CURRENCY, maximumFractionDigits: 0 });

/**
 * A pound amount in dollars, like "$5.16", or null when the rate table is
 * missing or lacks either currency. Western digits, like every other price on
 * the site; whole dollars from $100 up, where cents are only noise.
 */
export function usdPriceText(pounds: number, ratesPerYen: Record<string, number> | null): string | null {
  const usd = ratesPerYen?.[DISPLAY_CURRENCY];
  const egp = ratesPerYen?.[PLATFORM_CURRENCY];
  if (!usd || !egp || !Number.isFinite(pounds)) return null;
  const amount = (pounds * usd) / egp;
  return (Math.abs(amount) >= 100 ? USD_WHOLE : USD_FORMAT).format(amount);
}
