// Who came to a class session (lib/sessionAttendance.ts). A mistake here lists
// a teacher or admin as a student, lists someone twice, or files them under
// the wrong day.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SessionAttendance } from "@/models/SessionAttendance";
import { User } from "@/models/User";
import { countsAsAttendance, recordAttendance } from "@/lib/sessionAttendance";

let mongod: MongoMemoryServer;
const classId = new mongoose.Types.ObjectId();
// 22:30 UTC on 3 December is already 4 December in Cairo (UTC+2).
const LATE_EVENING = new Date("2026-12-03T22:30:00Z");

async function makeStudent(name: string) {
  const user = await User.create({
    name,
    email: `${name.toLowerCase()}@example.com`,
    passwordHash: "x",
    role: "student",
    status: "approved",
  });
  return user._id.toString();
}

const classBooking = (studentId: string) => ({ type: "class", classId, studentId });

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await SessionAttendance.init();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await SessionAttendance.deleteMany({});
  await User.deleteMany({});
});

describe("countsAsAttendance", () => {
  it("counts the booking's student in a class", () => {
    expect(countsAsAttendance(classBooking("s1"), "s1")).toBe(true);
  });

  // The teacher and a supervising admin join the same booking's room.
  it("does not count anyone else entering the room", () => {
    expect(countsAsAttendance(classBooking("s1"), "teacher")).toBe(false);
    expect(countsAsAttendance(classBooking("s1"), "admin-system")).toBe(false);
  });

  it("does not count 1-on-1 lessons, which have no class notes", () => {
    expect(countsAsAttendance({ type: "1on1", classId: null, studentId: "s1" }, "s1")).toBe(false);
  });
});

describe("recordAttendance", () => {
  it("files the student under the session's day in the platform timezone", async () => {
    const amal = await makeStudent("Amal");

    await recordAttendance(classBooking(amal), amal, LATE_EVENING);

    const rows = await SessionAttendance.find().lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ dateKey: "2026-12-04", name: "Amal" });
  });

  // A reload, a rejoin and a token renewal all ask for a token again.
  it("lists a student once however often they rejoin", async () => {
    const amal = await makeStudent("Amal");

    await recordAttendance(classBooking(amal), amal, LATE_EVENING);
    await recordAttendance(classBooking(amal), amal, new Date(LATE_EVENING.getTime() + 60_000));

    expect(await SessionAttendance.countDocuments()).toBe(1);
  });

  it("survives two joins of the same student at the same moment", async () => {
    const amal = await makeStudent("Amal");

    await Promise.all([
      recordAttendance(classBooking(amal), amal, LATE_EVENING),
      recordAttendance(classBooking(amal), amal, LATE_EVENING),
    ]);

    expect(await SessionAttendance.countDocuments()).toBe(1);
  });

  it("records nothing for the teacher", async () => {
    const amal = await makeStudent("Amal");

    await recordAttendance(classBooking(amal), "teacher-id", LATE_EVENING);

    expect(await SessionAttendance.countDocuments()).toBe(0);
  });
});
