// Sending one email to every student enrolled in a class (a new exam, new
// homework). The work itself already exists when this runs, so a failed send
// is logged, never thrown: students still find the work on their dashboard.
import mongoose from "mongoose";
import { sendEmail } from "@/lib/email";
import { User } from "@/models/User";

export async function mailEnrolledStudents(
  studentIds: readonly mongoose.Types.ObjectId[],
  build: (student: { name: string }) => { subject: string; html: string },
  what: string,
): Promise<void> {
  const students = await User.find({ _id: { $in: studentIds } }, { name: 1, email: 1 }).lean<
    { name: string; email: string }[]
  >();
  const sent = await Promise.allSettled(students.map((student) => sendEmail({ to: student.email, ...build(student) })));
  for (const result of sent) {
    if (result.status === "rejected") console.error(`${what} email failed:`, result.reason);
  }
}
