// Prices in the visitor's own currency (lib/money.ts, lib/countryCurrency.ts).
// A wrong rate direction here shows prices off by a factor of thousands.
import { describe, expect, it } from "vitest";
import { localPriceText, viewerCountry } from "@/lib/money";
import { currencyForCountry } from "@/lib/countryCurrency";

// Per one yen: 0.32 pounds, 0.0066 dollars, 0.0062 euros.
const RATES = { JPY: 1, EGP: 0.32, USD: 0.0066, EUR: 0.0062 };

describe("currencyForCountry", () => {
  it("knows single-country and shared currencies", () => {
    expect(currencyForCountry("EG")).toBe("EGP");
    expect(currencyForCountry("de")).toBe("EUR");
    expect(currencyForCountry("SN")).toBe("XOF");
  });

  it("is null for unknown or missing countries", () => {
    expect(currencyForCountry("ZZ")).toBeNull();
    expect(currencyForCountry(null)).toBeNull();
  });
});

describe("viewerCountry", () => {
  it("prefers the host's location header", () => {
    expect(viewerCountry("gb", ["en-US"])).toBe("GB");
  });

  // An Egyptian with an English (US) browser is still in Egypt: the header
  // wins whenever it is there, the language region is only a fallback.
  it("falls back to the first language with a region", () => {
    expect(viewerCountry(null, ["ar", "en-US"])).toBe("US");
  });

  it("is null when nothing names a country", () => {
    expect(viewerCountry(null, ["ar", "not a tag!"])).toBeNull();
  });
});

describe("localPriceText", () => {
  it("converts pounds through the yen table", () => {
    // 250 × 0.0066 ÷ 0.32 = 5.15625
    expect(localPriceText(250, "US", RATES, "en")).toBe("≈ $5.16");
  });

  it("drops cents on large amounts", () => {
    // 5000 × 0.0066 ÷ 0.32 = 103.125
    expect(localPriceText(5000, "US", RATES, "en")).toBe("≈ $103");
  });

  it("adds nothing for visitors in Egypt, free items, or unknown currencies", () => {
    expect(localPriceText(250, "EG", RATES, "en")).toBeNull();
    expect(localPriceText(0, "US", RATES, "en")).toBeNull();
    expect(localPriceText(250, "JP", { EGP: 0.32 }, "en")).toBeNull();
    expect(localPriceText(250, "US", null, "en")).toBeNull();
  });
});
