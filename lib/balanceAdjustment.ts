// An admin's manual change to a student's balance: a positive amount adds
// credit, a negative one records money owed (the balance may go below zero).

/** The largest single change accepted, against a mistyped extra zero or three. */
export const MAX_BALANCE_ADJUSTMENT = 1_000_000;

/** The amount to add, rounded to piastres, or null when it is not a usable
 *  non-zero number within the limit. */
export function parseBalanceAdjustment(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  const amount = Math.round(raw * 100) / 100;
  if (amount === 0 || Math.abs(amount) > MAX_BALANCE_ADJUSTMENT) return null;
  return amount;
}
