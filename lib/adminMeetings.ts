// The admin's list of rooms that can be joined. A room is reached through a
// booking, and a class has one booking per student that all share one room, so
// the bookings are folded into one entry per room.

export interface RoomBooking {
  _id: { toString(): string };
  meetingRoomName: string;
}

export interface MeetingRoom<B extends RoomBooking> {
  /** The booking the admin joins through; any booking of the room opens it. */
  booking: B;
  /** How many confirmed bookings share the room. */
  bookings: number;
}

/** One entry per room, in the order the rooms first appear. */
export function groupBookingsByRoom<B extends RoomBooking>(bookings: readonly B[]): MeetingRoom<B>[] {
  const rooms = new Map<string, MeetingRoom<B>>();
  for (const booking of bookings) {
    const room = rooms.get(booking.meetingRoomName);
    if (room) room.bookings += 1;
    else rooms.set(booking.meetingRoomName, { booking, bookings: 1 });
  }
  return [...rooms.values()];
}
