// Pinning a video tile (lib/roomLayout.ts).
import { describe, expect, it } from "vitest";
import { arrangeTiles, gridColumns } from "@/lib/roomLayout";

describe("arrangeTiles", () => {
  it("shows the plain grid when nothing is pinned", () => {
    expect(arrangeTiles(["me", "a", "b"], null)).toEqual({ pinned: null, others: ["me", "a", "b"] });
  });

  it("takes the pinned tile out of the strip and keeps the others in order", () => {
    expect(arrangeTiles(["me", "a", "b"], "a")).toEqual({ pinned: "a", others: ["me", "b"] });
  });

  // The pinned person left: an empty main area would be worse than the grid.
  it("falls back to the grid when the pinned person is gone", () => {
    expect(arrangeTiles(["me", "b"], "a")).toEqual({ pinned: null, others: ["me", "b"] });
  });
});

describe("gridColumns", () => {
  it("uses one column alone, two up to four people, three beyond", () => {
    expect(gridColumns(1)).toBe(1);
    expect(gridColumns(2)).toBe(2);
    expect(gridColumns(4)).toBe(2);
    expect(gridColumns(5)).toBe(3);
  });
});
