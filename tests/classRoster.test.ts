import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Booking } from "@/models/Booking";
import { Class } from "@/models/Class";
import { User } from "@/models/User";
import { listClassStudents, removeStudentFromClass } from "@/lib/classRoster";

let mongod: MongoMemoryServer;
const teacherId = new mongoose.Types.ObjectId();

async function makeStudent(name: string, balance = 0) {
  const user = await User.create({
    name,
    email: `${name.toLowerCase()}@example.com`,
    passwordHash: "x",
    role: "student",
    status: "approved",
    balance,
  });
  return user._id as mongoose.Types.ObjectId;
}

function makeClass(enrolledStudents: mongoose.Types.ObjectId[], overrides = {}) {
  return Class.create({
    teacherId,
    title: "Tajweed I",
    subject: "quran",
    startTime: new Date("2026-08-01T10:00:00Z"),
    endTime: new Date("2026-08-01T11:00:00Z"),
    price: 100,
    maxStudents: 2,
    enrolledStudents,
    meetingRoomName: "iwan-class-test",
    status: "open",
    ...overrides,
  });
}

function makeBooking(classId: mongoose.Types.ObjectId, studentId: mongoose.Types.ObjectId, overrides = {}) {
  return Booking.create({
    studentId,
    teacherId,
    type: "class",
    classId,
    status: "confirmed",
    pricePaid: 125,
    meetingRoomName: "iwan-class-test",
    ...overrides,
  });
}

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

describe("listClassStudents", () => {
  it("lists the enrolled students by name, and nothing else about them", async () => {
    const zayd = await makeStudent("Zayd");
    const amina = await makeStudent("Amina");
    await makeStudent("Outsider");
    const cls = await makeClass([zayd, amina]);

    const roster = await listClassStudents(cls._id);

    expect(roster).toEqual([
      { id: amina.toString(), name: "Amina" },
      { id: zayd.toString(), name: "Zayd" },
    ]);
  });

  it("answers null for a class that does not exist", async () => {
    expect(await listClassStudents(new mongoose.Types.ObjectId())).toBeNull();
  });
});

describe("removeStudentFromClass", () => {
  it("frees the seat, cancels the booking and returns the full amount paid", async () => {
    const student = await makeStudent("Amina", 10);
    const cls = await makeClass([student]);
    const booking = await makeBooking(cls._id, student);

    const result = await removeStudentFromClass(cls._id, student);

    expect(result).toEqual({ removed: true, refund: 125 });
    expect((await Class.findById(cls._id))!.enrolledStudents).toHaveLength(0);
    // A cancelled booking is what keeps the student out of the room.
    expect((await Booking.findById(booking._id))!.status).toBe("cancelled");
    expect((await User.findById(student))!.balance).toBe(135);
  });

  it("reopens a full class and leaves the other students alone", async () => {
    const leaving = await makeStudent("Amina");
    const staying = await makeStudent("Zayd");
    const cls = await makeClass([leaving, staying], { status: "full" });
    await makeBooking(cls._id, leaving);
    const kept = await makeBooking(cls._id, staying);

    await removeStudentFromClass(cls._id, leaving);

    const after = await Class.findById(cls._id);
    expect(after!.status).toBe("open");
    expect(after!.enrolledStudents.map(String)).toEqual([staying.toString()]);
    expect((await Booking.findById(kept._id))!.status).toBe("confirmed");
    expect((await User.findById(staying))!.balance).toBe(0);
  });

  it("refunds once when the same student is removed twice", async () => {
    // Two clicks, or two tabs: the second finds nothing left to cancel.
    const student = await makeStudent("Amina");
    const cls = await makeClass([student]);
    await makeBooking(cls._id, student);

    await removeStudentFromClass(cls._id, student);
    const second = await removeStudentFromClass(cls._id, student);

    expect(second).toEqual({ removed: false, refund: 0 });
    expect((await User.findById(student))!.balance).toBe(125);
  });

  it("refunds nothing for a booking that was never paid", async () => {
    const student = await makeStudent("Amina");
    const cls = await makeClass([student]);
    await makeBooking(cls._id, student, { status: "pending", pricePaid: undefined });

    const result = await removeStudentFromClass(cls._id, student);

    expect(result).toEqual({ removed: true, refund: 0 });
    expect((await User.findById(student))!.balance).toBe(0);
  });

  it("does not touch the student's bookings in other classes", async () => {
    const student = await makeStudent("Amina");
    const cls = await makeClass([student]);
    const other = await makeClass([student], { meetingRoomName: "iwan-class-other" });
    await makeBooking(cls._id, student);
    const otherBooking = await makeBooking(other._id, student, { meetingRoomName: "iwan-class-other" });

    await removeStudentFromClass(cls._id, student);

    expect((await Booking.findById(otherBooking._id))!.status).toBe("confirmed");
    expect((await Class.findById(other._id))!.enrolledStudents).toHaveLength(1);
  });
});
