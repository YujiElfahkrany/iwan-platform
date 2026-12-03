// The daily limits warning: which limits to report, the email, and the
// once-only bookkeeping. Dependencies are passed in so the flow is testable
// without Gmail or the providers.
import { LimitAlert } from "@/models/LimitAlert";
import { escapeHtml } from "@/lib/email";
import {
  ALERT_SHARE,
  LIMITS,
  alertsDue,
  formatLimitAmount,
  usedShare,
  type DueAlert,
  type LimitKey,
  type LimitReading,
} from "@/lib/limits/rules";

/** English names for the admin email (the admin dashboard uses the catalogs). */
const LIMIT_NAMES: Record<LimitKey, string> = {
  agora_minutes: "Agora call minutes",
  signaling_messages: "Agora messaging: messages (estimate)",
  signaling_peak: "Agora messaging: people connected at once",
  gemini_requests: "Gemini requests today",
  gmail_sends: "Emails sent today (Gmail)",
  database_storage: "Database storage (MongoDB Atlas)",
  recording_storage: "Recording storage (Cloudflare R2)",
};

function describe(reading: LimitReading): string {
  const spec = LIMITS[reading.key];
  const name = escapeHtml(LIMIT_NAMES[reading.key]);
  if (reading.status === "ok") {
    const pct = Math.round(usedShare(reading) * 100);
    return `<li><strong>${name}</strong>: ${formatLimitAmount(spec.unit, reading.used)} of ${formatLimitAmount(spec.unit, spec.cap)} (${pct}%)</li>`;
  }
  if (reading.status === "error") {
    return `<li><strong>${name}</strong>: could not be checked (${escapeHtml(reading.error)})</li>`;
  }
  return `<li><strong>${name}</strong>: not set up</li>`;
}

/** The warning email for the limits that are due. */
export function buildLimitsEmail(due: readonly DueAlert[], appUrl: string): { subject: string; html: string } {
  const near = due.filter((d) => d.reading.status === "ok").length;
  const subject =
    near > 0
      ? `Iwan Academy: ${near} plan limit${near === 1 ? "" : "s"} above ${ALERT_SHARE * 100}%`
      : "Iwan Academy: a plan limit could not be checked";
  const html = `
    <p>These limits need attention. A service stops when it reaches the limit of its current plan.</p>
    <ul>${due.map((d) => describe(d.reading)).join("")}</ul>
    <p><a href="${appUrl}/en/dashboard/admin">See all limits on the admin dashboard</a></p>
  `;
  return { subject, html };
}

export interface LimitCheckDeps {
  read: (now: Date) => Promise<LimitReading[]>;
  send: (email: { to: string; subject: string; html: string }) => Promise<void>;
  adminEmail: string;
  appUrl: string;
}

/**
 * Emails the admin about every limit that is due and not yet reported. A
 * warning is recorded only after the email went out, so a failed send is
 * retried on the next run instead of being lost.
 */
export async function runLimitCheck(now: Date, deps: LimitCheckDeps): Promise<{ reported: string[] }> {
  const due = alertsDue(await deps.read(now), now);
  if (due.length === 0) return { reported: [] };

  const sent = await LimitAlert.find({ key: { $in: due.map((d) => d.alertKey) } }, { key: 1 }).lean<{ key: string }[]>();
  const sentKeys = new Set(sent.map((s) => s.key));
  const fresh = due.filter((d) => !sentKeys.has(d.alertKey));
  if (fresh.length === 0) return { reported: [] };

  await deps.send({ to: deps.adminEmail, ...buildLimitsEmail(fresh, deps.appUrl) });
  await LimitAlert.insertMany(fresh.map((d) => ({ key: d.alertKey, sentAt: now })));
  return { reported: fresh.map((d) => d.alertKey) };
}
