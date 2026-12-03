// A platform price (Egyptian pounds) in the visitor's own currency, shown in
// brackets next to it. Rates are the same daily table the top-up uses, which
// counts every currency per one yen, so pounds convert through it:
//   local = pounds × (local per yen) ÷ (pounds per yen)
import { currencyForCountry } from "@/lib/countryCurrency";

export const PLATFORM_CURRENCY = "EGP";

/**
 * The visitor's country: from the host's location header when there is one,
 * otherwise from the first browser language that names a region ("en-US").
 */
export function viewerCountry(headerCountry: string | null, languages: readonly string[]): string | null {
  if (headerCountry && /^[A-Za-z]{2}$/.test(headerCountry)) return headerCountry.toUpperCase();
  for (const tag of languages) {
    try {
      const region = new Intl.Locale(tag).region;
      if (region && /^[A-Z]{2}$/.test(region)) return region;
    } catch {
      // Not a language tag; try the next one.
    }
  }
  return null;
}

/**
 * The bracket text for a price, like "≈ US$5.10", or null when there is
 * nothing to add: a free item, a visitor paying in pounds anyway, or a
 * currency the rate table does not have.
 */
export function localPriceText(
  pounds: number,
  country: string | null,
  ratesPerYen: Record<string, number> | null,
  locale: string,
): string | null {
  const currency = currencyForCountry(country);
  if (!currency || currency === PLATFORM_CURRENCY || !ratesPerYen || pounds <= 0) return null;
  const local = ratesPerYen[currency];
  const egp = ratesPerYen[PLATFORM_CURRENCY];
  if (!local || !egp) return null;
  const amount = (pounds * local) / egp;
  // Whole units once a price is large, where cents are only noise.
  const format = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: amount >= 100 ? 0 : 2,
    minimumFractionDigits: 0,
  });
  return `≈ ${format.format(amount)}`;
}
