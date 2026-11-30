import { describe, expect, it } from "vitest";
import { groupBookingsByRoom } from "@/lib/adminMeetings";

describe("groupBookingsByRoom", () => {
  it("folds a class's bookings into one room and counts them", () => {
    const rooms = groupBookingsByRoom([
      { _id: "b1", meetingRoomName: "iwan-class-a" },
      { _id: "b2", meetingRoomName: "iwan-class-a" },
      { _id: "b3", meetingRoomName: "iwan-class-a" },
    ]);

    expect(rooms).toEqual([{ booking: { _id: "b1", meetingRoomName: "iwan-class-a" }, bookings: 3 }]);
  });

  it("keeps separate rooms apart, in the order they first appear", () => {
    const rooms = groupBookingsByRoom([
      { _id: "b1", meetingRoomName: "iwan-1on1-x" },
      { _id: "b2", meetingRoomName: "iwan-class-a" },
      { _id: "b3", meetingRoomName: "iwan-1on1-x" },
    ]);

    expect(rooms.map((r) => [r.booking._id, r.bookings])).toEqual([
      ["b1", 2],
      ["b2", 1],
    ]);
  });

  it("returns nothing for no bookings", () => {
    expect(groupBookingsByRoom([])).toEqual([]);
  });
});
