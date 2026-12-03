// The session log (lib/sessionPresence.ts, lib/presenceRules.ts). A mistake here logs an admin as a
// participant, splits one stay into many, merges two stays into one, or files
// a lesson under the wrong day — and the platform fee counts held sessions
// from this log.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SessionPresence } from "@/models/SessionPresence";
import { User } from "@/models/User";
import { anyLessonLive, presenceRole, recordPresence } from "@/lib/sessionPresence";
import {
  MAX_PRESENCE_INTERVALS,
  PRESENCE_TIMEOUT_MS,
  extendIntervals,
  presenceSeconds,
} from "@/lib/presenceRules";

let mongod: MongoMemoryServer;
// 22:30 UTC on 3 December is already 4 December in Cairo (UTC+2).
const LATE_EVENING = new Date("2026-12-03T22:30:00Z");
const at = (minutes: number) => new Date(LATE_EVENING.getTime() + minutes * 60_000);
const teacherId = new mongoose.Types.ObjectId().toString();
const classId = new mongoose.Types.ObjectId().toString();

async function makeUser(name: string, role = "student") {
  const user = await User.create({
    name,
    email: `${name.toLowerCase()}@example.com`,
    passwordHash: "x",
    role,
    status: "approved",
  });
  return user._id.toString();
}

function classBooking(studentId: string) {
  return {
    _id: new mongoose.Types.ObjectId(),
    type: "class" as const,
    classId,
    studentId,
    teacherId,
    meetingRoomName: "iwan-class-abc",
  };
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await SessionPresence.init();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await SessionPresence.deleteMany({});
  await User.deleteMany({});
});

describe("presenceRole", () => {
  const booking = classBooking("s1");

  it("knows the booking's teacher and student", () => {
    expect(presenceRole(booking, teacherId)).toBe("teacher");
    expect(presenceRole(booking, "s1")).toBe("student");
  });

  // A supervising admin enters any room but is not part of the lesson.
  it("leaves anyone else out", () => {
    expect(presenceRole(booking, "admin-1")).toBeNull();
  });
});

describe("extendIntervals", () => {
  it("starts the first stretch at the first check-in", () => {
    expect(extendIntervals([], at(0))).toEqual([{ from: at(0), to: at(0) }]);
  });

  it("grows the current stretch when the check-in comes within the timeout", () => {
    const next = extendIntervals([{ from: at(0), to: at(1) }], at(2));
    expect(next).toEqual([{ from: at(0), to: at(2) }]);
  });

  // The boundary itself still counts as present: a check-in exactly on time
  // must not split a stay.
  it("treats a check-in exactly at the timeout as the same stretch", () => {
    const last = at(1);
    const onTime = new Date(last.getTime() + PRESENCE_TIMEOUT_MS);
    expect(extendIntervals([{ from: at(0), to: last }], onTime)).toHaveLength(1);
  });

  it("starts a new stretch after a longer silence (they left and came back)", () => {
    const next = extendIntervals([{ from: at(0), to: at(10) }], at(30));
    expect(next).toEqual([
      { from: at(0), to: at(10) },
      { from: at(30), to: at(30) },
    ]);
  });

  // Two tabs can deliver check-ins out of order; the stay must not shrink.
  it("never moves the end of a stretch backwards", () => {
    expect(extendIntervals([{ from: at(0), to: at(5) }], at(4))).toEqual([{ from: at(0), to: at(5) }]);
  });

  it("keeps only the newest stretches for a connection that flaps all lesson", () => {
    const many = Array.from({ length: MAX_PRESENCE_INTERVALS }, (_, i) => ({ from: at(i * 10), to: at(i * 10) }));
    const next = extendIntervals(many, at(MAX_PRESENCE_INTERVALS * 10 + 100));
    expect(next).toHaveLength(MAX_PRESENCE_INTERVALS);
    expect(next.at(-1)!.from).toEqual(at(MAX_PRESENCE_INTERVALS * 10 + 100));
  });
});

describe("presenceSeconds", () => {
  it("adds up all stretches", () => {
    expect(presenceSeconds([{ from: at(0), to: at(10) }, { from: at(30), to: at(35) }])).toBe(15 * 60);
  });

  it("is zero for nobody", () => {
    expect(presenceSeconds([])).toBe(0);
  });
});

describe("recordPresence", () => {
  it("files the person under the session's day in the platform timezone", async () => {
    const amal = await makeUser("Amal");

    await recordPresence(classBooking(amal), amal, LATE_EVENING);

    const rows = await SessionPresence.find().lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ dateKey: "2026-12-04", name: "Amal", role: "student", type: "class" });
  });

  it("logs the teacher too, as the teacher", async () => {
    await User.create({ _id: teacherId, name: "Sara", email: "sara@example.com", passwordHash: "x", role: "teacher", status: "approved" });

    await recordPresence(classBooking("s1"), teacherId, LATE_EVENING);

    expect(await SessionPresence.findOne().lean()).toMatchObject({ role: "teacher", name: "Sara" });
  });

  it("logs nothing for a supervising admin", async () => {
    const admin = await makeUser("Admin", "admin");

    await recordPresence(classBooking("s1"), admin, LATE_EVENING);

    expect(await SessionPresence.countDocuments()).toBe(0);
  });

  it("keeps one row per person and day, with one stretch while they stay", async () => {
    const amal = await makeUser("Amal");
    const booking = classBooking(amal);

    await recordPresence(booking, amal, at(0));
    await recordPresence(booking, amal, at(1));
    await recordPresence(booking, amal, at(2));

    const rows = await SessionPresence.find().lean();
    expect(rows).toHaveLength(1);
    expect(rows[0].intervals).toEqual([{ from: at(0), to: at(2) }]);
    expect(rows[0].lastSeenAt).toEqual(at(2));
  });

  it("survives two joins of the same person at the same moment", async () => {
    const amal = await makeUser("Amal");
    const booking = classBooking(amal);

    await Promise.all([recordPresence(booking, amal, at(0)), recordPresence(booking, amal, at(0))]);

    expect(await SessionPresence.countDocuments()).toBe(1);
  });

  it("logs a 1-on-1 lesson without a class", async () => {
    const amal = await makeUser("Amal");

    await recordPresence({ ...classBooking(amal), type: "1on1", classId: null, meetingRoomName: "iwan-1on1-x" }, amal, at(0));

    const row = await SessionPresence.findOne().lean();
    expect(row).toMatchObject({ type: "1on1", channel: "iwan-1on1-x" });
    expect(row!.classId).toBeUndefined();
  });
});

describe("anyLessonLive", () => {
  it("is false when nobody has been in a room", async () => {
    expect(await anyLessonLive(at(0))).toBe(false);
  });

  it("is true while someone checked in within the timeout", async () => {
    const amal = await makeUser("Amal");
    await recordPresence(classBooking(amal), amal, at(0));

    expect(await anyLessonLive(new Date(at(0).getTime() + PRESENCE_TIMEOUT_MS))).toBe(true);
  });

  // After the last check-in goes stale the lesson is over (or everyone dropped).
  it("is false once the last check-in is older than the timeout", async () => {
    const amal = await makeUser("Amal");
    await recordPresence(classBooking(amal), amal, at(0));

    expect(await anyLessonLive(new Date(at(0).getTime() + PRESENCE_TIMEOUT_MS + 1))).toBe(false);
  });
});
