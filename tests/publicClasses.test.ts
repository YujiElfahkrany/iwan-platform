import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Class } from "@/models/Class";
import { getPublicClass, listPublicClasses } from "@/lib/publicClasses";

// The test opens its own in-memory database, so the app's connect step (which
// insists on a configured address) has nothing left to do.
vi.mock("@/lib/mongodb", () => ({ connectDB: async () => {} }));

let mongod: MongoMemoryServer;
const teacherId = new mongoose.Types.ObjectId();

function makeClass(title: string, status: string) {
  return Class.create({
    teacherId,
    title,
    subject: "quran",
    startTime: new Date("2026-08-01T10:00:00Z"),
    endTime: new Date("2026-08-01T11:00:00Z"),
    price: 100,
    maxStudents: 2,
    enrolledStudents: [],
    meetingRoomName: `iwan-class-${title}`,
    status,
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
  await Class.deleteMany({});
});

describe("listPublicClasses", () => {
  // A class must not disappear from the site when its last seat is taken.
  it("keeps_a_full_class_in_the_list_marked_as_full", async () => {
    await makeClass("open-one", "open");
    await makeClass("full-one", "full");

    const classes = await listPublicClasses(null);

    const byTitle = Object.fromEntries(classes.map((c) => [c.title, c.isFull]));
    expect(byTitle).toEqual({ "open-one": false, "full-one": true });
  });

  // Finished and cancelled classes are no longer on offer.
  it("leaves_out_completed_and_cancelled_classes", async () => {
    await makeClass("done", "completed");
    await makeClass("off", "cancelled");

    const classes = await listPublicClasses(null);

    expect(classes).toEqual([]);
  });
});

describe("getPublicClass", () => {
  it("reports_a_full_class_as_full", async () => {
    const cls = await makeClass("full-one", "full");

    const found = await getPublicClass(cls._id.toString(), null);

    expect(found?.isFull).toBe(true);
  });
});
