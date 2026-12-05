// Session-by-session charging (lib/sessionBillingRules.ts): each held session
// costs its share, and all shares add up to exactly the class price.
import { describe, expect, it } from "vitest";
import { nextSessionCharge } from "@/lib/sessionBillingRules";

describe("nextSessionCharge", () => {
  it("charges one share of the price per session", () => {
    // 5000 / 24 = 208.333…
    expect(nextSessionCharge(5000, 24, 0)).toBe(208.33);
  });

  // Rounding each share down would leave 0.08 LE unpaid over the class.
  it("makes the last session absorb the rounding", () => {
    expect(nextSessionCharge(5000, 24, 23)).toBe(208.41);
    const total = Array.from({ length: 24 }, (_, i) => nextSessionCharge(5000, 24, i)).reduce((a, b) => a + b, 0);
    expect(Math.round(total * 100) / 100).toBe(5000);
  });

  it("charges nothing once every session is paid", () => {
    expect(nextSessionCharge(5000, 24, 24)).toBe(0);
  });

  it("charges the whole price for a one-session class", () => {
    expect(nextSessionCharge(300, 1, 0)).toBe(300);
  });

  it("charges nothing for a free class", () => {
    expect(nextSessionCharge(0, 10, 0)).toBe(0);
  });
});
