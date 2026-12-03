// Timing rules of the session log, kept free of the database so the video
// room (browser code) can share the check-in interval with the server.

/** One stretch of time a person was in the room without dropping out. */
export interface Stretch {
  from: Date;
  to: Date;
}

/** How often an open call checks in. */
export const PRESENCE_HEARTBEAT_MS = 60_000;
/**
 * Silence after which a person counts as gone: two missed check-ins plus some
 * slack for a slow network, so one late request does not split a stretch.
 */
export const PRESENCE_TIMEOUT_MS = 2.5 * PRESENCE_HEARTBEAT_MS;
/** Bounds a row whose connection flaps all lesson long. */
export const MAX_PRESENCE_INTERVALS = 200;

/**
 * The stretches after a check-in at `now`. Within the timeout of the last one
 * the current stretch grows to `now`; after a longer silence a new one starts.
 */
export function extendIntervals(
  intervals: readonly Stretch[],
  now: Date,
): Stretch[] {
  const last = intervals.at(-1);
  if (last && now.getTime() - last.to.getTime() <= PRESENCE_TIMEOUT_MS) {
    const to = now > last.to ? now : last.to;
    return [...intervals.slice(0, -1), { from: last.from, to }];
  }
  return [...intervals, { from: now, to: now }].slice(-MAX_PRESENCE_INTERVALS);
}

/** Total time in the room, in whole seconds. */
export function presenceSeconds(intervals: readonly Stretch[]): number {
  const ms = intervals.reduce((sum, i) => sum + (i.to.getTime() - i.from.getTime()), 0);
  return Math.round(ms / 1000);
}

