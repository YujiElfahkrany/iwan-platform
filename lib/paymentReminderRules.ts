// The once-a-day rule for payment reminders, shared by the server (which
// enforces it) and the admin table (which greys out the button). No database.

export const REMINDER_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** Whether a student reminded at `sentAt` was reminded too recently to remind again at `now`. */
export function remindedRecently(sentAt: Date | string | null | undefined, now: Date): boolean {
  if (!sentAt) return false;
  return now.getTime() - new Date(sentAt).getTime() < REMINDER_COOLDOWN_MS;
}
