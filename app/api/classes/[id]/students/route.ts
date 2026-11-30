import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Class } from "@/models/Class";
import { listClassStudents, removeStudentFromClass } from "@/lib/classRoster";

type Params = { params: Promise<{ id: string }> };

/**
 * The class, if the signed-in user is the teacher who owns it — or, where
 * `adminToo` says so, an admin; otherwise the error response to send back.
 */
async function ownClassOrError(
  id: string,
  { adminToo }: { adminToo: boolean },
): Promise<{ classId: string } | { error: NextResponse }> {
  const session = await auth();
  const isAdmin = adminToo && session?.user?.role === "admin";
  if (!session?.user || (session.user.role !== "teacher" && !isAdmin)) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (!mongoose.isValidObjectId(id)) {
    return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  }
  await connectDB();
  const cls = await Class.findById(id).select("teacherId").lean<{ teacherId: mongoose.Types.ObjectId } | null>();
  if (!cls) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  if (!isAdmin && cls.teacherId.toString() !== session.user.id) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { classId: id };
}

/** The students enrolled in a class: for its own teacher, and for an admin. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const own = await ownClassOrError((await params).id, { adminToo: true });
    if ("error" in own) return own.error;
    return NextResponse.json((await listClassStudents(own.classId)) ?? []);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/** Removes one student (`?studentId=`) from one of the teacher's own classes. */
export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const own = await ownClassOrError((await params).id, { adminToo: false });
    if ("error" in own) return own.error;

    const studentId = req.nextUrl.searchParams.get("studentId");
    if (!studentId || !mongoose.isValidObjectId(studentId)) {
      return NextResponse.json({ error: "Invalid student" }, { status: 400 });
    }

    const result = await removeStudentFromClass(own.classId, studentId);
    if (!result.removed) return NextResponse.json({ error: "Student is not in this class" }, { status: 404 });
    return NextResponse.json(result);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
