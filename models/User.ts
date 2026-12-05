import mongoose, { Schema, model, models } from "mongoose";

export interface IUser {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: "student" | "teacher" | "admin";
  status: "pending" | "approved" | "rejected";
  gender?: "male" | "female";
  balance: number;
  avatar?: string;
  phone?: string;
  resetTokenHash?: string;
  resetTokenExpiry?: Date;
  /** False until a new account proves its email address. Accounts from before
   * verification existed have no value and count as verified. */
  emailVerified?: boolean;
  verifyCodeHash?: string;
  verifyCodeExpiry?: Date;
  verifyCodeSentAt?: Date;
  verifyAttempts?: number;
  /** When an admin last emailed this student about a negative balance. */
  paymentReminderSentAt?: Date;
  createdAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["student", "teacher", "admin"], required: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "approved" },
    gender: { type: String, enum: ["male", "female"] },
    balance: { type: Number, default: 0 },
    avatar: { type: String },
    phone: { type: String },
    resetTokenHash: { type: String },
    resetTokenExpiry: { type: Date },
    emailVerified: { type: Boolean },
    verifyCodeHash: { type: String },
    verifyCodeExpiry: { type: Date },
    verifyCodeSentAt: { type: Date },
    verifyAttempts: { type: Number },
    paymentReminderSentAt: { type: Date },
  },
  { timestamps: true }
);

export const User = models.User ?? model<IUser>("User", UserSchema);
