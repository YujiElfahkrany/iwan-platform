import { Schema, model, models } from "mongoose";

/** A limit warning already emailed to the admin, so each one goes out once. */
export interface ILimitAlert {
  /** From alertsDue in lib/limits/rules.ts: limit plus period, e.g. "gmail_sends:2026-12-03". */
  key: string;
  sentAt: Date;
}

const LimitAlertSchema = new Schema<ILimitAlert>({
  key: { type: String, required: true, unique: true },
  sentAt: { type: Date, required: true },
});

export const LimitAlert = models.LimitAlert ?? model<ILimitAlert>("LimitAlert", LimitAlertSchema);
