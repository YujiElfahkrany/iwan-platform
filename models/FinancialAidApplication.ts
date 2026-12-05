import mongoose, { Schema, model, models } from "mongoose";
import { AID_DOC_KINDS, EDUCATION_LEVELS, EMPLOYMENT_STATUSES, type NewAidApplication } from "@/lib/financialAid";

export interface IFinancialAidApplication extends NewAidApplication {
  _id: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  status: "pending" | "approved" | "rejected";
  /** Pounds credited to the balance on approval. */
  creditAmount?: number;
  /** The admin's words to the student, sent with the decision. */
  decisionNote?: string;
  decidedAt?: Date;
  decidedBy?: string;
  createdAt: Date;
}

const DocumentSchema = new Schema(
  {
    kind: { type: String, enum: AID_DOC_KINDS, required: true },
    key: { type: String, required: true },
    name: { type: String, required: true },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
  },
  { _id: false }
);

const FinancialAidApplicationSchema = new Schema<IFinancialAidApplication>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    country: { type: String, required: true },
    city: { type: String, default: "" },
    educationLevel: { type: String, enum: EDUCATION_LEVELS, required: true },
    institution: { type: String, default: "" },
    previousStudy: { type: String, required: true },
    goals: { type: String, required: true },
    weeklyHours: { type: Number, required: true },
    employmentStatus: { type: String, enum: EMPLOYMENT_STATUSES, required: true },
    householdSize: { type: Number, required: true },
    monthlyIncome: { type: Number, required: true },
    incomeCurrency: { type: String, required: true },
    requestedAmount: { type: Number, required: true },
    isMinor: { type: Boolean, required: true },
    documents: { type: [DocumentSchema], required: true },
    creditAmount: { type: Number },
    decisionNote: { type: String },
    decidedAt: { type: Date },
    decidedBy: { type: String },
  },
  { timestamps: true }
);

// One open application per student: a second one waits for the first decision.
FinancialAidApplicationSchema.index(
  { studentId: 1 },
  { unique: true, partialFilterExpression: { status: "pending" }, name: "one_pending_per_student" }
);

export const FinancialAidApplication =
  models.FinancialAidApplication ??
  model<IFinancialAidApplication>("FinancialAidApplication", FinancialAidApplicationSchema);
