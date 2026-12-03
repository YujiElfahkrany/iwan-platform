// Daily counts of calls to services that do not report usage back to us.
import { UsageCounter } from "@/models/UsageCounter";
import { periodKey } from "@/lib/limits/rules";

export type CountedService = "gmail" | "gemini";

/**
 * Adds one use of a service to today's count. A failed count is logged and
 * not thrown: the email or request it counts has already happened and must
 * not be reported to its caller as failed.
 */
export async function countUsage(name: CountedService, now = new Date()): Promise<void> {
  try {
    await UsageCounter.updateOne(
      { name, day: periodKey("day", now) },
      { $inc: { count: 1 } },
      { upsert: true }
    );
  } catch (err) {
    console.error(`usage counter (${name}):`, err);
  }
}

/** Uses of a service so far today. */
export async function usageToday(name: CountedService, now: Date): Promise<number> {
  const row = await UsageCounter.findOne({ name, day: periodKey("day", now) }).lean<{ count: number }>();
  return row?.count ?? 0;
}
