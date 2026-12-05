// Admin balance changes (lib/balanceAdjustment.ts): credit or debt, never nothing.
import { describe, expect, it } from "vitest";
import { MAX_BALANCE_ADJUSTMENT, parseBalanceAdjustment } from "@/lib/balanceAdjustment";

describe("parseBalanceAdjustment", () => {
  it("accepts credit", () => {
    expect(parseBalanceAdjustment(500)).toBe(500);
  });

  // An admin records what a student owes, e.g. a session taken before paying.
  it("accepts a negative amount", () => {
    expect(parseBalanceAdjustment(-200)).toBe(-200);
  });

  it("rounds to piastres", () => {
    expect(parseBalanceAdjustment(10.005)).toBe(10.01);
  });

  it("refuses zero, non-numbers and amounts past the limit", () => {
    expect(parseBalanceAdjustment(0)).toBeNull();
    expect(parseBalanceAdjustment("200")).toBeNull();
    expect(parseBalanceAdjustment(Number.NaN)).toBeNull();
    expect(parseBalanceAdjustment(-(MAX_BALANCE_ADJUSTMENT + 1))).toBeNull();
  });
});
