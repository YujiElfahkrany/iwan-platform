// Pairing of camera and screen connections (lib/screenShare.ts). A mistake here
// shows a sharer twice, hides their camera, or makes a browser download its own
// screen.
import { describe, expect, it } from "vitest";
import { groupParticipants, screenOwner, screenUidFor } from "@/lib/screenShare";

const ME = "aaaaaaaaaaaaaaaaaaaaaaaa";
const TEACHER = "bbbbbbbbbbbbbbbbbbbbbbbb";
const STUDENT = "cccccccccccccccccccccccc";

describe("screenOwner", () => {
  it("recovers the user behind a screen connection", () => {
    expect(screenOwner(screenUidFor(TEACHER))).toBe(TEACHER);
  });

  it("treats an ordinary user id as not a screen", () => {
    expect(screenOwner(TEACHER)).toBeNull();
  });

  // The suffix alone has no owner; reading it as one would create a nameless tile.
  it("rejects a bare suffix", () => {
    expect(screenOwner("-screen")).toBeNull();
  });
});

describe("groupParticipants", () => {
  it("joins a sharer's camera and screen into one participant", () => {
    const camera = { uid: TEACHER };
    const screen = { uid: screenUidFor(TEACHER) };

    const people = groupParticipants([camera, screen], ME);

    expect(people).toEqual([{ id: TEACHER, camera, screen }]);
  });

  it("gives someone who is not sharing a camera only", () => {
    const camera = { uid: STUDENT };

    expect(groupParticipants([camera], ME)).toEqual([{ id: STUDENT, camera, screen: null }]);
  });

  // The screen connection can be announced before the camera connection.
  it("pairs the two whichever arrives first, keeping first-seen order", () => {
    const users = [{ uid: screenUidFor(TEACHER) }, { uid: STUDENT }, { uid: TEACHER }];

    const people = groupParticipants(users, ME);

    expect(people.map((p) => p.id)).toEqual([TEACHER, STUDENT]);
    expect(people[0].camera).toBe(users[2]);
    expect(people[0].screen).toBe(users[0]);
  });

  // Our own screen connection appears to our camera connection as a remote
  // user; showing it would subscribe to our own upload.
  it("leaves out our own screen connection", () => {
    const users = [{ uid: screenUidFor(ME) }, { uid: STUDENT }];

    expect(groupParticipants(users, ME).map((p) => p.id)).toEqual([STUDENT]);
  });
});
