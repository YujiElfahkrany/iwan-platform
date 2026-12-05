// Prices shown in dollars (lib/money.ts). A wrong rate direction here shows
// prices off by a factor of thousands.
import { describe, expect, it } from "vitest";
import { usdPriceText } from "@/lib/money";

// Per one yen: 0.32 pounds, 0.0066 dollars.
const RATES = { JPY: 1, EGP: 0.32, USD: 0.0066 };

describe("usdPriceText", () => {
  it("converts pounds through the yen table", () => {
    // 250 × 0.0066 ÷ 0.32 = 5.15625
    expect(usdPriceText(250, RATES)).toBe("$5.16");
  });

  it("drops cents on large amounts", () => {
    // 5000 × 0.0066 ÷ 0.32 = 103.125
    expect(usdPriceText(5000, RATES)).toBe("$103");
  });

  // Teacher earnings can be zero; the dollar figure still shows.
  it("shows zero as $0", () => {
    expect(usdPriceText(0, RATES)).toBe("$0");
  });

  it("is null without a usable rate table", () => {
    expect(usdPriceText(250, null)).toBeNull();
    expect(usdPriceText(250, { EGP: 0.32 })).toBeNull();
    expect(usdPriceText(250, { USD: 0.0066 })).toBeNull();
  });
});
