// The platform fee shown to admins (lib/platformFee.ts). It is money: a wrong
// cap or rounding here overstates what the platform earned.
import { describe, expect, it } from "vitest";
import { platformFeeReport } from "@/lib/platformFee";

const nawawi = { id: "c1", title: "Forty Hadith", price: 5000, totalSessions: 24, students: 4 };
const days = (...keys: string[]) => new Set(keys);

describe("platformFeeReport", () => {
  // The example the fee was specified with: one session of a 24-session,
  // 5000 LE class with 4 students, at 25%.
  it("earns the share of one session's price per student per held session", () => {
    const report = platformFeeReport([nawawi], new Map([["c1", days("2026-12-02")]]), 0.25);
    expect(report.rows[0]).toMatchObject({ perSession: 208.33, held: 1, earned: 833.33, fee: 208.33 });
    expect(report.total).toBe(208.33);
  });

  it("leaves out classes that have not met", () => {
    expect(platformFeeReport([nawawi], new Map(), 0.25)).toEqual({ rows: [], total: 0 });
  });

  // A make-up day beyond the course length was not paid for separately.
  it("never counts more sessions than the course has", () => {
    const short = { ...nawawi, totalSessions: 2 };
    const report = platformFeeReport([short], new Map([["c1", days("a", "b", "c")]]), 0.25);
    expect(report.rows[0].held).toBe(2);
    // 5000 / 2 = 2500 per session × 4 students × 2 sessions × 25%
    expect(report.rows[0].fee).toBe(5000);
  });

  it("treats a class saved without a session count as a single session", () => {
    const report = platformFeeReport([{ ...nawawi, totalSessions: 0 }], new Map([["c1", days("a")]]), 0.25);
    expect(report.rows[0]).toMatchObject({ totalSessions: 1, fee: 5000 });
  });

  it("adds the classes up, biggest fee first", () => {
    const reading = { id: "c2", title: "Reading", price: 250, totalSessions: 6, students: 4 };
    const report = platformFeeReport(
      [reading, nawawi],
      new Map([["c1", days("x")], ["c2", days("y", "z")]]),
      0.25,
    );
    expect(report.rows.map((r) => r.id)).toEqual(["c1", "c2"]);
    // 208.333… + 83.333… rounded once, not per class (which would give 291.66).
    expect(report.total).toBe(291.67);
  });
});
