/**
 * Moving the floating "Need help?" button out of the way.
 *
 * The button keeps its usual corner in the page layout; a drag only shifts it
 * by an offset (in screen pixels) from that corner, so nothing else on the page
 * moves. Holding the button for LONG_PRESS_MS arms the drag; moving the finger
 * or mouse before that counts as an ordinary scroll or tap.
 */

export interface Offset {
  x: number;
  y: number;
}

/** The button's box at its usual corner (no offset applied). */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export const LONG_PRESS_MS = 1000;
/** A held finger always wobbles a little; less than this is still "holding". */
export const MOVE_TOLERANCE_PX = 8;
export const OFFSET_STORAGE_KEY = "iwan:help-button-offset";

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Limits an offset so the whole button stays inside the screen. */
export function clampOffset(offset: Offset, home: Box, viewport: Viewport): Offset {
  return {
    x: clamp(offset.x, -home.left, viewport.width - home.left - home.width),
    y: clamp(offset.y, -home.top, viewport.height - home.top - home.height),
  };
}

/** True once the pointer has travelled far enough that it is no longer a hold. */
export function movedBeyondTolerance(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= MOVE_TOLERANCE_PX;
}

/** Reads a saved offset; null when nothing usable was saved. */
export function parseStoredOffset(raw: string | null): Offset | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === "object" &&
      value !== null &&
      Number.isFinite((value as Offset).x) &&
      Number.isFinite((value as Offset).y)
    ) {
      return { x: (value as Offset).x, y: (value as Offset).y };
    }
  } catch {
    // Not JSON: treated the same as nothing saved.
  }
  return null;
}
