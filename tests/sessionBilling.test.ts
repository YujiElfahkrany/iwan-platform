// Charging per-session bookings when the teacher holds a session
// (lib/sessionBilling.ts). A mistake here charges a student twice for one
// session, charges on a day without a session, or charges old bookings that
// were already paid in full.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Booking } from "@/models/Booking";
import { Class } from "@/models/Class";
import { User } from "@/models/User";
import { chargeHeldSession } from "@/lib/sessionBilling";

// Tuesdays and Thursdays at 10:00 UTC, from Tuesday 1 December.
const TUESDAY = new Date("2026-12-08T10:05:00Z");
const WEDNESDAY = new Date("2026-12-09T10:05:00Z");
const THURSDAY = new Date("2026-12-10T10:05:00Z");

let mongod: MongoMemoryServer;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Class.deleteMany({}), Booking.deleteMany({})]);
});

async function setup(bookingOverrides: Record<string, unknown> = {}) {
  const teacher = await User.create({ name: "T", email: "t@example.com", passwordHash: "x", role: "teacher" });
  const student = await User.create({ name: "S", email: "s@example.com", passwordHash: "x", role: "student", balance: 0 });
  const cls = await Class.create({
    teacherId: teacher._id,
    title: "Tajweed",
    subject: "quran",
    startTime: new Date("2026-12-01T10:00:00Z"),
    endTime: new Date("2026-12-01T11:00:00Z"),
    daysOfWeek: ["tuesday", "thursday"],
    totalSessions: 24,
    price: 5000,
    maxStudents: 5,
    enrolledStudents: [student._id],
    meetingRoomName: "iwan-class-billing",
    status: "open",
  });
  const booking = await Booking.create({
    studentId: student._id,
    teacherId: teacher._id,
    type: "class",
    classId: cls._id,
    meetingRoomName: cls.meetingRoomName,
    status: "confirmed",
    billing: "per_session",
    fullPrice: 5000,
    pricePaid: 0,
    sessionsCharged: 0,
    chargedDays: [],
    ...bookingOverrides,
  });
  return { cls, student, booking };
}

async function balanceOf(id: mongoose.Types.ObjectId) {
  return (await User.findById(id).lean<{ balance: number }>())!.balance;
}

describe("chargeHeldSession", () => {
  it("charges one session's share, not the whole class", async () => {
    const { cls, student, booking } = await setup();
    expect(await chargeHeldSession(cls._id, TUESDAY)).toBe(1);
    expect(await balanceOf(student._id)).toBe(-208.33);
    const after = await Booking.findById(booking._id).lean<{ pricePaid: number; sessionsCharged: number }>();
    expect(after).toMatchObject({ pricePaid: 208.33, sessionsCharged: 1 });
  });

  // The teacher checks in every minute; only the first check-in of the day charges.
  it("charges a session once however often the teacher checks in", async () => {
    const { cls, student } = await setup();
    await Promise.all([chargeHeldSession(cls._id, TUESDAY), chargeHeldSession(cls._id, TUESDAY)]);
    await chargeHeldSession(cls._id, TUESDAY);
    expect(await balanceOf(student._id)).toBe(-208.33);
  });

  it("charges each held session day", async () => {
    const { cls, student } = await setup();
    await chargeHeldSession(cls._id, TUESDAY);
    await chargeHeldSession(cls._id, THURSDAY);
    expect(await balanceOf(student._id)).toBe(-416.66);
  });

  it("charges nothing on a day the class has no session", async () => {
    const { cls, student } = await setup();
    expect(await chargeHeldSession(cls._id, WEDNESDAY)).toBe(0);
    expect(await balanceOf(student._id)).toBe(0);
  });

  // Bookings from before were charged the whole price at enrolment.
  it("leaves bookings paid in full alone", async () => {
    const { cls, student } = await setup({ billing: undefined, pricePaid: 5000 });
    expect(await chargeHeldSession(cls._id, TUESDAY)).toBe(0);
    expect(await balanceOf(student._id)).toBe(0);
  });

  it("stops once every session is paid", async () => {
    const { cls, student } = await setup({ sessionsCharged: 24, pricePaid: 5000 });
    expect(await chargeHeldSession(cls._id, TUESDAY)).toBe(0);
    expect(await balanceOf(student._id)).toBe(0);
  });

  it("does not charge a cancelled booking", async () => {
    const { cls, student } = await setup({ status: "cancelled" });
    await chargeHeldSession(cls._id, TUESDAY);
    expect(await balanceOf(student._id)).toBe(0);
  });
});
