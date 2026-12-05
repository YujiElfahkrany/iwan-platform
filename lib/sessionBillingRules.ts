// Paying for a class session by session: a student enrolled in a 24-session
// class pays one 24th of the price each time a session is held, instead of the
// whole price at enrolment. No database here.

/** Rounds to whole piastres (two decimals). */
function toPiastres(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/**
 * What the next held session costs. Every session costs the price divided by
 * the number of sessions, rounded to piastres; the last one takes whatever
 * rounding left over, so the sessions always add up to the full price
 * (5000 over 24 sessions: 23 × 208.33 + 208.41). Zero once every session is paid.
 */
export function nextSessionCharge(fullPrice: number, totalSessions: number, sessionsCharged: number): number {
  const sessions = Math.max(1, Math.floor(totalSessions));
  if (sessionsCharged >= sessions || fullPrice <= 0) return 0;
  const each = toPiastres(fullPrice / sessions);
  if (sessionsCharged === sessions - 1) return toPiastres(fullPrice - each * (sessions - 1));
  return each;
}
