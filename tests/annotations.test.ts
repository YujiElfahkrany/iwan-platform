// Pen and eraser on a shared screen (lib/annotations.ts): the message checks,
// the stroke list, and the geometry. The canvas painting itself needs a browser.
import { describe, expect, it } from "vitest";
import {
  applyDraw,
  keepScreens,
  parseDrawMessage,
  strokeKey,
  strokesHitBy,
  toFramePoint,
  MAX_POINTS_PER_MESSAGE,
  MAX_STROKES_PER_SCREEN,
  type AnnotationState,
  type DrawPointsMessage,
  type Point,
  type Stroke,
} from "@/lib/annotations";

const SCREEN = "teacher";
const ALICE = "alice";
const BOB = "bob";

function points(id: string, pts: Point[]): DrawPointsMessage {
  return { v: 1, type: "draw", screen: SCREEN, op: "points", id, color: "#e11d48", width: 0.006, points: pts };
}

describe("parseDrawMessage", () => {
  it("accepts a well-formed points message", () => {
    const msg = points("1", [[0.1, 0.2]]);

    expect(parseDrawMessage({ ...msg })).toEqual(msg);
  });

  // The colour ends up as a canvas style; only plain hex colours are let through.
  it("rejects a colour that is not a six-digit hex colour", () => {
    expect(parseDrawMessage({ ...points("1", [[0, 0]]), color: "red" })).toBeNull();
  });

  // A point outside the picture cannot come from our own pen, which clamps.
  it("rejects a point outside the picture", () => {
    expect(parseDrawMessage({ ...points("1", [[1.2, 0.5]]) })).toBeNull();
  });

  it("rejects more points than one message may carry", () => {
    const many = Array.from({ length: MAX_POINTS_PER_MESSAGE + 1 }, (): Point => [0.5, 0.5]);

    expect(parseDrawMessage({ ...points("1", many) })).toBeNull();
  });

  it("accepts erase and clear messages", () => {
    expect(parseDrawMessage({ v: 1, type: "draw", screen: SCREEN, op: "erase", ids: ["alice:1"] })).toEqual({
      v: 1, type: "draw", screen: SCREEN, op: "erase", ids: ["alice:1"],
    });
    expect(parseDrawMessage({ v: 1, type: "draw", screen: SCREEN, op: "clear" })).toEqual({
      v: 1, type: "draw", screen: SCREEN, op: "clear",
    });
  });

  it("rejects an unknown operation", () => {
    expect(parseDrawMessage({ v: 1, type: "draw", screen: SCREEN, op: "explode" })).toBeNull();
  });
});

describe("applyDraw", () => {
  it("starts a stroke on the first message and extends it on the next", () => {
    let state: AnnotationState = {};

    state = applyDraw(state, ALICE, points("1", [[0.1, 0.1]]));
    state = applyDraw(state, ALICE, points("1", [[0.2, 0.2], [0.3, 0.3]]));

    expect(state[SCREEN]).toHaveLength(1);
    expect(state[SCREEN][0].points).toEqual([[0.1, 0.1], [0.2, 0.2], [0.3, 0.3]]);
  });

  // Both people number their strokes from 1; they must not merge into one line.
  it("keeps two senders' strokes apart even when they use the same id", () => {
    let state: AnnotationState = {};

    state = applyDraw(state, ALICE, points("1", [[0.1, 0.1]]));
    state = applyDraw(state, BOB, points("1", [[0.9, 0.9]]));

    expect(state[SCREEN].map((s) => s.id)).toEqual([strokeKey(ALICE, "1"), strokeKey(BOB, "1")]);
  });

  it("erases exactly the named strokes, whoever drew them", () => {
    let state: AnnotationState = {};
    state = applyDraw(state, ALICE, points("1", [[0.1, 0.1]]));
    state = applyDraw(state, BOB, points("1", [[0.9, 0.9]]));

    state = applyDraw(state, BOB, { v: 1, type: "draw", screen: SCREEN, op: "erase", ids: [strokeKey(ALICE, "1")] });

    expect(state[SCREEN].map((s) => s.id)).toEqual([strokeKey(BOB, "1")]);
  });

  it("clears only the screen it names", () => {
    let state: AnnotationState = {};
    state = applyDraw(state, ALICE, points("1", [[0.1, 0.1]]));
    state = applyDraw(state, ALICE, { ...points("2", [[0.5, 0.5]]), screen: "other" });

    state = applyDraw(state, BOB, { v: 1, type: "draw", screen: SCREEN, op: "clear" });

    expect(state[SCREEN]).toEqual([]);
    expect(state.other).toHaveLength(1);
  });

  it("drops the oldest stroke once a screen is full", () => {
    let state: AnnotationState = {};
    for (let i = 0; i <= MAX_STROKES_PER_SCREEN; i++) {
      state = applyDraw(state, ALICE, points(String(i), [[0.5, 0.5]]));
    }

    expect(state[SCREEN]).toHaveLength(MAX_STROKES_PER_SCREEN);
    expect(state[SCREEN][0].id).toBe(strokeKey(ALICE, "1"));
  });

  it("leaves the previous state untouched", () => {
    const before = applyDraw({}, ALICE, points("1", [[0.1, 0.1]]));
    const snapshot = JSON.stringify(before);

    applyDraw(before, ALICE, points("1", [[0.2, 0.2]]));

    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

describe("keepScreens", () => {
  it("forgets the drawings of a screen that stopped being shared", () => {
    const state = applyDraw({}, ALICE, points("1", [[0.1, 0.1]]));

    expect(keepScreens(state, [])).toEqual({});
  });

  // Returning the same object lets React skip a re-render.
  it("returns the same state when nothing is stale", () => {
    const state = applyDraw({}, ALICE, points("1", [[0.1, 0.1]]));

    expect(keepScreens(state, [SCREEN])).toBe(state);
  });
});

describe("toFramePoint", () => {
  // A 16:9 picture letterboxed in a 1000x1000 tile: 1000x562.5, 218.75 px down.
  const rect = { dx: 0, dy: 218.75, w: 1000, h: 562.5 };

  it("maps the picture's centre to (0.5, 0.5)", () => {
    expect(toFramePoint(500, 500, rect)).toEqual([0.5, 0.5]);
  });

  it("maps the picture's top-left corner to (0, 0)", () => {
    expect(toFramePoint(0, 218.75, rect)).toEqual([0, 0]);
  });

  // A press in the black bar above the picture lands on its top edge.
  it("holds a press outside the picture on the nearest edge", () => {
    expect(toFramePoint(500, 10, rect)).toEqual([0.5, 0]);
  });
});

describe("strokesHitBy", () => {
  const ASPECT = 16 / 9;
  const RADIUS = 0.02;
  const horizontal: Stroke = { id: "h", color: "#ffffff", width: 0.006, points: [[0.2, 0.5], [0.8, 0.5]] };
  const dot: Stroke = { id: "d", color: "#ffffff", width: 0.006, points: [[0.5, 0.1]] };

  it("hits a line when the eraser is on it, between its points", () => {
    expect(strokesHitBy([horizontal], [0.5, 0.5], RADIUS, ASPECT)).toEqual(["h"]);
  });

  it("misses a line that is further away than the eraser reaches", () => {
    expect(strokesHitBy([horizontal], [0.5, 0.56], RADIUS, ASPECT)).toEqual([]);
  });

  it("does not hit beyond the end of a line", () => {
    expect(strokesHitBy([horizontal], [0.9, 0.5], RADIUS, ASPECT)).toEqual([]);
  });

  // 0.015 of the width is 0.027 of the height on a 16:9 picture: out of reach
  // sideways, although the same number would be within reach vertically.
  it("measures sideways distance in the picture's real proportions", () => {
    expect(strokesHitBy([dot], [0.515, 0.1], RADIUS, ASPECT)).toEqual([]);
    expect(strokesHitBy([dot], [0.5, 0.115], RADIUS, ASPECT)).toEqual(["d"]);
  });

  it("hits a single dot", () => {
    expect(strokesHitBy([dot, horizontal], [0.5, 0.1], RADIUS, ASPECT)).toEqual(["d"]);
  });
});
