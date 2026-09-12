// Reading classes for the pages anyone can open: the browse list and one class's
// own page. Both go through here so the two can never disagree on what a visitor
// is shown — and so neither can leak a field (the Agora room name above all)
// that only lib/classResponse.ts decides about for the HTTP API.
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { Class } from "@/models/Class";
import { User } from "@/models/User";
import { studentClassPrice } from "@/lib/pricing";

export interface PublicClass {
  id: string;
  teacherId: string;
  teacherName: string;
  title: string;
  description: string;
  subject: string;
  startTime: string;
  endTime: string;
  /** What a student would pay. Only shown to signed-in visitors. */
  price: number;
  maxStudents: number;
  enrolledCount: number;
  totalSessions: number;
  curriculumCount: number;
  imageUpdatedAt: string | null;
}

const SUBJECT_MAP: Record<string, string[]> = {
  quran: ["قرآن", "quran"],
  tajweed: ["تجويد", "tajweed"],
  fiqh: ["فقه", "fiqh"],
  aqeedah: ["عقيدة", "aqeedah"],
  seerah: ["سيرة", "seerah"],
  hadith: ["حديث", "hadith"],
  arabic: ["عرب", "arabic"],
  tafseer: ["تفسير", "tafseer"],
};

export const SUBJECT_KEYS = Object.keys(SUBJECT_MAP);

function buildRegex(subject: string) {
  const terms = SUBJECT_MAP[subject] ?? [subject];
  return new RegExp(terms.join("|"), "i");
}

/** Shape of one class document as the queries below read it. */
interface ClassDoc {
  _id: { toString(): string };
  teacherId: { toString(): string };
  title: string;
  description: string;
  subject: string;
  startTime: Date;
  endTime: Date;
  price: number;
  maxStudents: number;
  enrolledStudents: unknown[];
  totalSessions?: number;
  curriculum?: unknown[];
  imageUpdatedAt?: Date;
}

function toPublicClass(cls: ClassDoc, teacherName: string): PublicClass {
  return {
    id: cls._id.toString(),
    teacherId: cls.teacherId.toString(),
    teacherName,
    title: cls.title,
    description: cls.description,
    subject: cls.subject,
    startTime: cls.startTime.toISOString(),
    endTime: cls.endTime.toISOString(),
    price: studentClassPrice(cls.price),
    maxStudents: cls.maxStudents,
    enrolledCount: cls.enrolledStudents.length,
    totalSessions: cls.totalSessions ?? 0,
    curriculumCount: cls.curriculum?.length ?? 0,
    imageUpdatedAt: cls.imageUpdatedAt ? cls.imageUpdatedAt.toISOString() : null,
  };
}

/** Open classes, newest start first, optionally narrowed to one subject. */
export async function listPublicClasses(subject?: string): Promise<PublicClass[]> {
  try {
    await connectDB();
    const filter: Record<string, unknown> = { status: "open" };
    if (subject) filter.subject = { $regex: buildRegex(subject) };

    const classes = await Class.find(filter).sort({ startTime: 1 }).limit(50).lean<ClassDoc[]>();
    const teacherIds = [...new Set(classes.map((c) => c.teacherId.toString()))];
    const teachers = await User.find({ _id: { $in: teacherIds } }).lean();
    const teacherMap = Object.fromEntries(teachers.map((t) => [t._id.toString(), t.name]));

    return classes.map((c) => toPublicClass(c, teacherMap[c.teacherId.toString()] ?? ""));
  } catch {
    return [];
  }
}

/**
 * One class by id, or null when it does not exist or is not open to the public.
 * A malformed id is answered the same way, since this is reached straight from a
 * shared link anyone can retype — but a database failure is left to throw, so an
 * outage shows as an error page instead of masquerading as a deleted class.
 */
export async function getPublicClass(id: string): Promise<PublicClass | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const cls = await Class.findOne({
    _id: id,
    status: { $in: ["open", "full"] },
  }).lean<ClassDoc | null>();
  if (!cls) return null;
  const teacher = await User.findById(cls.teacherId, { name: 1 }).lean<{ name?: string } | null>();
  return toPublicClass(cls, teacher?.name ?? "");
}
