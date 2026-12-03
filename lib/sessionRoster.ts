// Who is who in a session room: the names everybody in the room sees on the
// video tiles and in the recording. A class has many bookings sharing one
// room, so the room's people are the students of its confirmed bookings plus
// the teacher.
import mongoose from "mongoose";
import { Booking } from "@/models/Booking";
import { User } from "@/models/User";

/** User id → display name. Names only: a classmate's e-mail or phone number
 *  is none of the room's business. */
export type RoomNames = Record<string, string>;

export async function listRoomNames(meetingRoomName: string): Promise<RoomNames> {
  const bookings = await Booking.find({ meetingRoomName, status: "confirmed" })
    .select("studentId teacherId")
    .lean<{ studentId: mongoose.Types.ObjectId; teacherId: mongoose.Types.ObjectId }[]>();
  const ids = new Set<string>();
  for (const booking of bookings) {
    ids.add(booking.studentId.toString());
    ids.add(booking.teacherId.toString());
  }
  if (ids.size === 0) return {};
  const users = await User.find({ _id: { $in: [...ids] } })
    .select("name")
    .lean<{ _id: mongoose.Types.ObjectId; name: string }[]>();
  return Object.fromEntries(users.map((user) => [user._id.toString(), user.name]));
}
