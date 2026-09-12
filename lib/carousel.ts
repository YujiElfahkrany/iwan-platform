// The arithmetic behind the endless featured-classes carousel, kept apart from
// the component so it can be reasoned about and tested on its own.

/**
 * How many copies of the class list the track holds. Three is the smallest
 * number that always has a full copy to the left and to the right of the one
 * being looked at, which is what lets the scroll position be moved back to the
 * middle copy without anything visibly jumping.
 */
export const COPIES = 3;

/** Positions rendered in the track for a list of `count` classes. */
export function trackLength(count: number): number {
  return count * COPIES;
}

/** Which class a track position shows. */
export function classIndexAt(position: number, count: number): number {
  if (count <= 0) return 0;
  return ((position % count) + count) % count;
}

/** Where the middle copy of a class sits, the position the track starts at. */
export function middleCopyOf(classIndex: number, count: number): number {
  return count * Math.floor(COPIES / 2) + classIndex;
}

/**
 * The position to jump to, without animating, when scrolling has wandered out of
 * the middle copy — or null while it is still inside it.
 *
 * Keeping the viewer in the middle copy is what makes the carousel endless: the
 * same class is shown before and after the jump, so only the scroll offset
 * changes and nothing on screen moves.
 */
export function rebasePosition(position: number, count: number): number | null {
  if (count <= 0) return null;
  const middleStart = count * Math.floor(COPIES / 2);
  if (position >= middleStart && position < middleStart + count) return null;
  return middleCopyOf(classIndexAt(position, count), count);
}
