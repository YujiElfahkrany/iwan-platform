// Top-up conversion to yen (lib/fx.ts). An error here makes a student pay too
// little (and wait for a refused top-up) or too much.
import { describe, expect, it } from "vitest";
import { parseJpyRates, toJpy } from "@/lib/fx";

const feed = {
  result: "success",
  base_code: "JPY",
  time_last_update_utc: "Thu, 03 Dec 2026 00:02:31 +0000",
  rates: { JPY: 1, EGP: 0.32, USD: 0.0066, bad: 5, ZZZ: -1 },
};

describe("parseJpyRates", () => {
  it("keeps the valid currency codes and rates", () => {
    expect(parseJpyRates(feed)).toEqual({
      rates: { JPY: 1, EGP: 0.32, USD: 0.0066 },
      updatedAt: "Thu, 03 Dec 2026 00:02:31 +0000",
    });
  });

  it("refuses a failed answer or one with another base currency", () => {
    expect(parseJpyRates({ ...feed, result: "error" })).toBeNull();
    expect(parseJpyRates({ ...feed, base_code: "USD" })).toBeNull();
  });

  // The wallet is in Egyptian pounds; a table without them is useless here.
  it("refuses a table without the Egyptian pound", () => {
    expect(parseJpyRates({ ...feed, rates: { JPY: 1, USD: 0.0066 } })).toBeNull();
  });
});

describe("toJpy", () => {
  const rates = { EGP: 0.32, USD: 0.0066, JPY: 1 };

  it("divides by the units one yen buys", () => {
    expect(toJpy(1000, "EGP", rates)).toBe(3125);
  });

  // Yen has no smaller unit, and paying a yen short gets a top-up refused.
  it("rounds up to a whole yen", () => {
    expect(toJpy(10, "USD", rates)).toBe(1516); // 1515.15…
  });

  it("leaves yen as yen", () => {
    expect(toJpy(500, "JPY", rates)).toBe(500);
  });

  it("gives nothing for an unknown currency or a non-positive amount", () => {
    expect(toJpy(10, "XXX", rates)).toBeNull();
    expect(toJpy(0, "EGP", rates)).toBeNull();
    expect(toJpy(Number.NaN, "EGP", rates)).toBeNull();
  });
});
