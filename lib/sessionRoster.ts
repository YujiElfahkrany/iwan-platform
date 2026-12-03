// Who is who in a session room: the names and photos everybody in the room
// sees on the video tiles (the photo while a camera is off), and the names in
// the recording. A class has many bookings sharing one
// room, so the room's people are the students of its confirmed bookings plus
// the teacher.
import mongoose from "mongoose";
import { Booking } from "@/models/Booking";
import { User } from "@/models/User";

/** What the room shows of one person. Name and photo only: a classmate's
 *  e-mail or phone number is none of the room's business. */
export interface RoomPerson {
  name: string;
  avatar: string | null;
}

/** User id → that person. */
export type RoomPeople = Record<string, RoomPerson>;

export async function listRoomPeople(meetingRoomName: string): Promise<RoomPeople> {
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
    .select("name avatar")
    .lean<{ _id: mongoose.Types.ObjectId; name: string; avatar?: string }[]>();
  return Object.fromEntries(
    users.map((user) => [user._id.toString(), { name: user.name, avatar: user.avatar || null }]),
  );
}
