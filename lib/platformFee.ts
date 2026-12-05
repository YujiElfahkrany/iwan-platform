// The platform's fee on group classes, earned per session actually held: a
// class's price covers all its sessions, so each held session earns
// price ÷ sessions per enrolled student, and the platform keeps its share.
import { PLATFORM_FEE_SHARE } from "@/lib/pricing";
import { transcriptDateKey } from "@/lib/sessionNotes";
import { Class } from "@/models/Class";
import { Recording } from "@/models/Recording";
import { SessionPresence } from "@/models/SessionPresence";
import { SessionScreenshot } from "@/models/SessionScreenshot";
import { SessionTranscript } from "@/models/SessionTranscript";

export interface FeeClass {
  id: string;
  title: string;
  price: number;
  totalSessions: number;
  students: number;
}

export interface FeeRow extends FeeClass {
  /** What one student pays for one session. */
  perSession: number;
  held: number;
  /** What the enrolled students paid for the held sessions. */
  earned: number;
  fee: number;
}

export interface FeeReport {
  rows: FeeRow[];
  total: number;
}

const toMoney = (amount: number) => Math.round(amount * 100) / 100;

/**
 * One row per class that held a session, biggest fee first. Held sessions are
 * capped at the course length, so an extra day (a make-up, a test call) never
 * earns more than the class was paid for.
 */
export function platformFeeReport(
  classes: readonly FeeClass[],
  heldDays: ReadonlyMap<string, ReadonlySet<string>>,
  share: number = PLATFORM_FEE_SHARE,
): FeeReport {
  const rows = classes
    .map((c) => {
      const sessions = Math.max(c.totalSessions, 1);
      const held = Math.min(heldDays.get(c.id)?.size ?? 0, sessions);
      const perSession = c.price / sessions;
      const earned = perSession * c.students * held;
      return {
        row: { ...c, totalSessions: sessions, perSession: toMoney(perSession), held, earned: toMoney(earned), fee: toMoney(earned * share) },
        exactFee: earned * share,
      };
    })
    .filter(({ row }) => row.held > 0)
    .sort((a, b) => b.exactFee - a.exactFee);
  // Summed before rounding, so the total does not drift a piastre per class.
  return { rows: rows.map(({ row }) => row), total: toMoney(rows.reduce((sum, r) => sum + r.exactFee, 0)) };
}

/**
 * The days each class met. The session log is the record: a day counts once
 * its teacher was in the room. Days from before the log existed count when
 * the lesson left something behind — a transcript, a screenshot or a recording.
 */
export async function heldClassDays(): Promise<Map<string, Set<string>>> {
  const classes = await Class.find({}, { meetingRoomName: 1 }).lean<{ _id: unknown; meetingRoomName: string }[]>();
  const classOfRoom = new Map(classes.map((c) => [c.meetingRoomName, String(c._id)]));
  const [presence, transcripts, screenshots, recordings] = await Promise.all([
    SessionPresence.find({ type: "class", role: "teacher" }, { classId: 1, dateKey: 1 }).lean<{ classId: unknown; dateKey: string }[]>(),
    SessionTranscript.find({}, { channel: 1, dateKey: 1 }).lean<{ channel: string; dateKey: string }[]>(),
    SessionScreenshot.find({}, { classId: 1, dateKey: 1 }).lean<{ classId: unknown; dateKey: string }[]>(),
    Recording.find({}, { channel: 1, startedAt: 1 }).lean<{ channel: string; startedAt: Date }[]>(),
  ]);

  const days = new Map<string, Set<string>>();
  const add = (classId: string | undefined, dateKey: string) => {
    if (!classId) return;
    let set = days.get(classId);
    if (!set) days.set(classId, (set = new Set()));
    set.add(dateKey);
  };
  for (const p of presence) add(String(p.classId), p.dateKey);
  for (const s of screenshots) add(String(s.classId), s.dateKey);
  // Transcripts and recordings are kept per room, so they are matched to their class by room.
  for (const t of transcripts) add(classOfRoom.get(t.channel), t.dateKey);
  for (const r of recordings) add(classOfRoom.get(r.channel), transcriptDateKey(r.startedAt));
  return days;
}

/** The fee report over every class, as the admin dashboard shows it. */
export async function loadPlatformFeeReport(): Promise<FeeReport> {
  const [classes, held] = await Promise.all([
    Class.find({}, { title: 1, price: 1, totalSessions: 1, enrolledStudents: 1 }).lean<
      { _id: unknown; title: string; price: number; totalSessions?: number; enrolledStudents: unknown[] }[]
    >(),
    heldClassDays(),
  ]);
  return platformFeeReport(
    classes.map((c) => ({
      id: String(c._id),
      title: c.title,
      price: c.price,
      totalSessions: c.totalSessions ?? 1,
      students: c.enrolledStudents.length,
    })),
    held,
  );
}
