import mongoose, { Schema, model, models } from "mongoose";

/** Homework a teacher set for a class, usually right after a session ends.
 *  Students hand it in as a file (an AssignmentSubmission with homeworkId). */
export interface IHomework {
  _id: mongoose.Types.ObjectId;
  classId: mongoose.Types.ObjectId;
  teacherId: mongoose.Types.ObjectId;
  title: string;
  instructions: string;
  maxMarks: number;
  /** Files are accepted strictly before this moment. */
  deadline: Date;
  createdAt: Date;
}

const HomeworkSchema = new Schema<IHomework>(
  {
    classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    teacherId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true },
    instructions: { type: String, default: "" },
    maxMarks: { type: Number, required: true },
    deadline: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

HomeworkSchema.index({ classId: 1, deadline: -1 });

if (process.env.NODE_ENV !== "production" && models.Homework) {
  delete (models as Record<string, unknown>).Homework;
}
export const Homework = models.Homework ?? model<IHomework>("Homework", HomeworkSchema);
