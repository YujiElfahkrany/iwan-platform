import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Class } from "@/models/Class";
import { Homework, type IHomework } from "@/models/Homework";
import { AssignmentSubmission } from "@/models/AssignmentSubmission";
import { mailEnrolledStudents } from "@/lib/classMail";
import { homeworkAssignedEmail } from "@/lib/homeworkEmails";
import { validateNewHomework } from "@/lib/homework";

interface ClassLite {
  _id: mongoose.Types.ObjectId;
  title: string;
  enrolledStudents: mongoose.Types.ObjectId[];
}

/**
 * The homework list. A teacher gets the homework they set, with how many
 * students handed in; a student gets the homework of the classes they are
 * enrolled in, with their own hand-in.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id: userId, role } = session.user;
    if (role !== "teacher" && role !== "student") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectDB();
    const classFilter = role === "teacher" ? { teacherId: userId } : { enrolledStudents: userId };
    const classes = await Class.find(classFilter, { title: 1, enrolledStudents: 1 }).lean<ClassLite[]>();
    const classById = new Map(classes.map((cls) => [cls._id.toString(), cls]));

    const homework = await Homework.find({ classId: { $in: classes.map((cls) => cls._id) } })
      .sort({ deadline: -1 })
      .lean<IHomework[]>();
    const submissionFilter: Record<string, unknown> = { homeworkId: { $in: homework.map((h) => h._id) } };
    if (role === "student") submissionFilter.studentId = userId;
    const submissions = await AssignmentSubmission.find(submissionFilter, { homeworkId: 1, status: 1, mark: 1, feedback: 1 }).lean<
      { homeworkId: mongoose.Types.ObjectId; status: string; mark?: number; feedback?: string }[]
    >();

    return NextResponse.json({
      homework: homework.map((h) => {
        const handedIn = submissions.filter((s) => s.homeworkId.toString() === h._id.toString());
        const cls = classById.get(h.classId.toString());
        const base = {
          id: h._id.toString(),
          title: h.title,
          instructions: h.instructions,
          maxMarks: h.maxMarks,
          classTitle: cls?.title ?? "",
          deadline: h.deadline.toISOString(),
        };
        if (role === "teacher") {
          return { ...base, studentCount: cls?.enrolledStudents.length ?? 0, submittedCount: handedIn.length };
        }
        const mine = handedIn[0];
        return {
          ...base,
          submission: mine ? { status: mine.status, mark: mine.mark ?? null, feedback: mine.feedback } : null,
        };
      }),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/** A teacher sets homework for one of their classes; every enrolled student is emailed. */
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "teacher") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    if (!mongoose.Types.ObjectId.isValid(body?.classId)) {
      return NextResponse.json({ error: "Choose a class" }, { status: 400 });
    }
    const checked = validateNewHomework(body, new Date());
    if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 });

    await connectDB();
    const cls = await Class.findById(body.classId, { title: 1, teacherId: 1, enrolledStudents: 1 }).lean<
      (ClassLite & { teacherId: mongoose.Types.ObjectId }) | null
    >();
    if (!cls) return NextResponse.json({ error: "Class not found" }, { status: 404 });
    if (cls.teacherId.toString() !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const homework = await Homework.create({ classId: cls._id, teacherId: session.user.id, ...checked.value });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
    await mailEnrolledStudents(
      cls.enrolledStudents,
      (student) =>
        homeworkAssignedEmail({
          studentName: student.name,
          homeworkTitle: homework.title,
          classTitle: cls.title,
          instructions: homework.instructions,
          maxMarks: homework.maxMarks,
          deadline: homework.deadline,
          appUrl,
        }),
      "Homework",
    );

    return NextResponse.json({ id: homework._id.toString() }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
