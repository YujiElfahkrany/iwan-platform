import { describe, expect, it } from "vitest";
import {
  clampOffset,
  movedBeyondTolerance,
  parseStoredOffset,
  MOVE_TOLERANCE_PX,
} from "@/lib/helpButtonDrag";

// A 100×130 button resting 24px from the bottom-right corner of a 400×800 screen.
const HOME = { left: 276, top: 646, width: 100, height: 130 };
const SCREEN = { width: 400, height: 800 };

describe("clampOffset", () => {
  it("keeps an offset that leaves the button on screen unchanged", () => {
    expect(clampOffset({ x: -100, y: -300 }, HOME, SCREEN)).toEqual({ x: -100, y: -300 });
  });

  it("stops the button at the start and top edges", () => {
    expect(clampOffset({ x: -999, y: -999 }, HOME, SCREEN)).toEqual({ x: -276, y: -646 });
  });

  it("stops the button at the end and bottom edges", () => {
    // Only the 24px gap to the corner is left to move into.
    expect(clampOffset({ x: 999, y: 999 }, HOME, SCREEN)).toEqual({ x: 24, y: 24 });
  });

  it("pulls a saved spot back on screen after the window got smaller", () => {
    // Saved on a wide laptop window, then the window was narrowed.
    expect(clampOffset({ x: -900, y: 0 }, HOME, SCREEN).x).toBe(-276);
  });
});

describe("movedBeyondTolerance", () => {
  it("ignores the small wobble of a finger held still", () => {
    expect(movedBeyondTolerance(MOVE_TOLERANCE_PX - 1, 0)).toBe(false);
  });

  it("reports a move once the finger travels past the tolerance", () => {
    expect(movedBeyondTolerance(MOVE_TOLERANCE_PX, MOVE_TOLERANCE_PX)).toBe(true);
  });
});

describe("parseStoredOffset", () => {
  it("reads a saved spot", () => {
    expect(parseStoredOffset('{"x":-40,"y":-200}')).toEqual({ x: -40, y: -200 });
  });

  it("returns null when nothing was saved", () => {
    expect(parseStoredOffset(null)).toBeNull();
  });

  // Storage is shared with whatever else ran on this origin; a bad value must
  // leave the button at its usual corner rather than break the page.
  it("returns null for a value of the wrong shape", () => {
    expect(parseStoredOffset('{"x":"a"}')).toBeNull();
    expect(parseStoredOffset("not json")).toBeNull();
  });
});
