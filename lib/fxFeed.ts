// Server-side read of the exchange-rate feed, shared by the top-up converter
// and the local-currency prices. Goes through the data cache, so the whole
// site makes one request to the feed per half day.
import { FX_CACHE_SECONDS, FX_FEED_URL, parseJpyRates, type JpyRates } from "@/lib/fx";

export async function loadJpyRates(): Promise<JpyRates> {
  const res = await fetch(FX_FEED_URL, { next: { revalidate: FX_CACHE_SECONDS } });
  if (!res.ok) throw new Error(`exchange rate feed answered ${res.status}`);
  const rates = parseJpyRates(await res.json());
  if (!rates) throw new Error("exchange rate feed sent an unusable table");
  return rates;
}
