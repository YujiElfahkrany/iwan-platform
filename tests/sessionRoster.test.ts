// Names and photos shown on the video tiles (lib/sessionRoster.ts). A mistake
// here shows the wrong person, or people from another class.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Booking } from "@/models/Booking";
import { User } from "@/models/User";
import { listRoomPeople } from "@/lib/sessionRoster";

let mongod: MongoMemoryServer;
const ROOM = "iwan-class-room1";

async function makeUser(name: string, role = "student", avatar?: string) {
  const user = await User.create({
    name,
    avatar,
    email: `${name.toLowerCase()}@example.com`,
    passwordHash: "x",
    role,
    status: "approved",
  });
  return user._id as mongoose.Types.ObjectId;
}

const CLASS_ID = new mongoose.Types.ObjectId();

function makeBooking(studentId: mongoose.Types.ObjectId, teacherId: mongoose.Types.ObjectId, overrides = {}) {
  return Booking.create({
    studentId,
    teacherId,
    type: "class",
    classId: CLASS_ID,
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

describe("listRoomPeople", () => {
  it("names the teacher and every confirmed student of the room, with photos", async () => {
    const teacher = await makeUser("Huda", "teacher");
    const amal = await makeUser("Amal", "student", "data:image/jpeg;base64,AAA");
    const omar = await makeUser("Omar");
    await makeBooking(amal, teacher);
    await makeBooking(omar, teacher);

    const people = await listRoomPeople(ROOM);

    expect(people).toEqual({
      [teacher.toString()]: { name: "Huda", avatar: null },
      [amal.toString()]: { name: "Amal", avatar: "data:image/jpeg;base64,AAA" },
      [omar.toString()]: { name: "Omar", avatar: null },
    });
  });

  // A student who cancelled can no longer enter, so classmates have no reason
  // to see their name.
  it("leaves out students whose booking is not confirmed", async () => {
    const teacher = await makeUser("Huda", "teacher");
    const gone = await makeUser("Gone");
    await makeBooking(gone, teacher, { status: "cancelled" });

    expect(await listRoomPeople(ROOM)).toEqual({});
  });

  it("leaves out people from another room", async () => {
    const teacher = await makeUser("Huda", "teacher");
    const other = await makeUser("Other");
    await makeBooking(other, teacher, { meetingRoomName: "iwan-class-room2" });

    expect(await listRoomPeople(ROOM)).toEqual({});
  });
});
