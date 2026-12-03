import { Schema, model, models } from "mongoose";

/**
 * Our own daily count of calls to a service whose usage the provider does not
 * report back (emails sent through Gmail, Gemini requests), for the limits check.
 */
export interface IUsageCounter {
  /** The service, e.g. "gmail" or "gemini". */
  name: string;
  /** Day in the platform timezone, YYYY-MM-DD. */
  day: string;
  count: number;
}

const UsageCounterSchema = new Schema<IUsageCounter>({
  name: { type: String, required: true },
  day: { type: String, required: true },
  count: { type: Number, default: 0 },
});

UsageCounterSchema.index({ name: 1, day: 1 }, { unique: true });

export const UsageCounter =
  models.UsageCounter ?? model<IUsageCounter>("UsageCounter", UsageCounterSchema);
