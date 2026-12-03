// Names shown on the video tiles (lib/sessionRoster.ts). A mistake here shows
// the wrong person's name, or names from another class.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Booking } from "@/models/Booking";
import { User } from "@/models/User";
import { listRoomNames } from "@/lib/sessionRoster";

let mongod: MongoMemoryServer;
const ROOM = "iwan-class-room1";

async function makeUser(name: string, role = "student") {
  const user = await User.create({
    name,
    email: `${name.toLowerCase()}@example.com`,
    passwordHash: "x",
    role,
    status: "approved",
  });
  return user._id as mongoose.Types.ObjectId;
}

function makeBooking(studentId: mongoose.Types.ObjectId, teacherId: mongoose.Types.ObjectId, overrides = {}) {
  return Booking.create({
    studentId,
    teacherId,
    type: "class",
    status: "confirmed",
    meetingRoomName: ROOM,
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
  await Booking.deleteMany({});
  await User.deleteMany({});
});

describe("listRoomNames", () => {
  it("names the teacher and every confirmed student of the room", async () => {
    const teacher = await makeUser("Huda", "teacher");
    const amal = await makeUser("Amal");
    const omar = await makeUser("Omar");
    await makeBooking(amal, teacher);
    await makeBooking(omar, teacher);

    const names = await listRoomNames(ROOM);

    expect(names).toEqual({
      [teacher.toString()]: "Huda",
      [amal.toString()]: "Amal",
      [omar.toString()]: "Omar",
    });
  });

  // A student who cancelled can no longer enter, so classmates have no reason
  // to see their name.
  it("leaves out students whose booking is not confirmed", async () => {
    const teacher = await makeUser("Huda", "teacher");
    const gone = await makeUser("Gone");
    await makeBooking(gone, teacher, { status: "cancelled" });

    expect(await listRoomNames(ROOM)).toEqual({});
  });

  it("leaves out people from another room", async () => {
    const teacher = await makeUser("Huda", "teacher");
    const other = await makeUser("Other");
    await makeBooking(other, teacher, { meetingRoomName: "iwan-class-room2" });

    expect(await listRoomNames(ROOM)).toEqual({});
  });
});
