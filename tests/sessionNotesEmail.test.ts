// The "notes are ready" email (lib/sessionNotesEmail.ts). A mistake here mails
// someone who was not in the lesson, sends a student to the teacher's pages,
// or lets a name inject HTML into the email. Only the teacher is mailed: the
// students hear once the teacher has approved the notes.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SessionPresence } from "@/models/SessionPresence";
import { Class } from "@/models/Class";
import { User } from "@/models/User";
import { buildApprovedNotesEmail, buildNotesReadyEmail, emailNotesReady } from "@/lib/sessionNotesEmail";

const APP = "https://iwan.example";
let mongod: MongoMemoryServer;

describe("buildNotesReadyEmail", () => {
  const base = { appUrl: APP, name: "Amal", role: "student" as const, dateKey: "2026-12-02" };

  it("links each language block to the reader's own notes card", () => {
    const { html } = buildNotesReadyEmail({ ...base, source: { classId: "c1" }, classTitle: "Nahw" });
    for (const locale of ["ar", "en", "ru"]) {
      expect(html).toContain(`${APP}/${locale}/dashboard/student/classes#notes-class-c1`);
    }
  });

  it("puts the class title after the subjects", () => {
    const { subject } = buildNotesReadyEmail({ ...base, source: { classId: "c1" }, classTitle: "Nahw" });
    expect(subject.endsWith("— Nahw")).toBe(true);
  });

  // The class can be deleted between the session and the email.
  it("names the lesson generically when the class title is gone", () => {
    const { html } = buildNotesReadyEmail({ ...base, source: { classId: "c1" } });
    expect(html).toContain("your class");
  });

  it("escapes names and titles typed by users", () => {
    const { html } = buildNotesReadyEmail({ ...base, name: "<b>x</b>", source: { classId: "c1" }, classTitle: "<i>t</i>" });
    expect(html).not.toContain("<b>x</b>");
    expect(html).not.toContain("<i>t</i>");
  });
});

describe("buildApprovedNotesEmail", () => {
  const note = { ar: "الأفعال", en: "Verbs\nHomework: p. 5", ru: "Глаголы" };

  it("carries the notes in every language, one paragraph per line", () => {
    const { html } = buildApprovedNotesEmail({ appUrl: APP, name: "Amal", source: { classId: "c1" }, classTitle: "Nahw", dateKey: "2026-12-02", note });
    expect(html).toContain("<p>Verbs</p><p>Homework: p. 5</p>");
    expect(html).toContain("<p>الأفعال</p>");
    expect(html).toContain("<p>Глаголы</p>");
  });

  it("links students to their own notes card", () => {
    const { html } = buildApprovedNotesEmail({ appUrl: APP, name: "Amal", source: { classId: "c1" }, dateKey: "2026-12-02", note });
    expect(html).toContain(`${APP}/en/dashboard/student/classes#notes-class-c1`);
  });

  // The teacher typed these notes; they must not become markup in the email.
  it("escapes the notes text", () => {
    const { html } = buildApprovedNotesEmail({ appUrl: APP, name: "Amal", source: { classId: "c1" }, dateKey: "2026-12-02", note: { ...note, en: "<script>x</script>" } });
    expect(html).not.toContain("<script>");
  });
});

describe("emailNotesReady", () => {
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
    await Promise.all([SessionPresence.deleteMany({}), User.deleteMany({}), Class.deleteMany({})]);
  });

  async function makeUser(name: string, role: string) {
    const u = await User.create({ name, email: `${name.toLowerCase()}@example.com`, passwordHash: "x", role, status: "approved" });
    return u._id;
  }

  async function logPresence(userId: mongoose.Types.ObjectId, role: "teacher" | "student", extra: object) {
    const now = new Date("2026-12-02T10:00:00Z");
    await SessionPresence.create({
      channel: "room-1",
      dateKey: "2026-12-02",
      bookingId: new mongoose.Types.ObjectId(),
      teacherId: new mongoose.Types.ObjectId(),
      userId,
      role,
      name: "x",
      firstJoinedAt: now,
      lastSeenAt: now,
      intervals: [{ from: now, to: now }],
      ...extra,
    });
  }

  // Students hear about the notes only after the teacher approves them.
  it("mails only the teacher, with the teacher's link", async () => {
    const cls = await Class.create({
      teacherId: new mongoose.Types.ObjectId(), title: "Nahw", subject: "Arabic",
      startTime: new Date(), endTime: new Date(), price: 100, maxStudents: 5, meetingRoomName: "room-1",
    });
    const sara = await makeUser("Sara", "teacher");
    const amal = await makeUser("Amal", "student");
    await logPresence(sara, "teacher", { type: "class", classId: cls._id });
    await logPresence(amal, "student", { type: "class", classId: cls._id });
    const sent: { to: string; html: string }[] = [];

    const count = await emailNotesReady({ channel: "room-1", dateKey: "2026-12-02" }, APP, async (m) => {
      sent.push(m);
    });

    expect(count).toBe(1);
    expect(sent[0].to).toBe("sara@example.com");
    expect(sent[0].html).toContain(`/dashboard/teacher/classes#notes-class-${cls._id}`);
  });

  // Enrolled students who skipped the session were not part of it.
  it("mails nobody when the log has nobody for that day", async () => {
    const sent: unknown[] = [];
    const count = await emailNotesReady({ channel: "room-1", dateKey: "2026-12-02" }, APP, async (m) => {
      sent.push(m);
    });
    expect(count).toBe(0);
    expect(sent).toEqual([]);
  });

  it("reports a failed send as nothing sent", async () => {
    const sara = await makeUser("Sara", "teacher");
    await logPresence(sara, "teacher", { type: "class", classId: new mongoose.Types.ObjectId() });

    const count = await emailNotesReady({ channel: "room-1", dateKey: "2026-12-02" }, APP, async () => {
      throw new Error("bounce");
    });

    expect(count).toBe(0);
  });
});
