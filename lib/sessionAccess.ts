// Who may enter a booking's room. The session page, the Agora token endpoint
// and the recording-state poll all ask here, so the three can never disagree.

interface BookingParties {
  studentId: { toString(): string };
  teacherId: { toString(): string };
  status: string;
}

interface Viewer {
  id: string;
  role?: string;
}

/**
 * The booking's student and teacher may join once it is confirmed (paid for).
 * An admin may join any confirmed booking's room, at any time, to supervise.
 */
export function canJoinSession(booking: BookingParties, viewer: Viewer): boolean {
  if (booking.status !== "confirmed") return false;
  if (viewer.role === "admin") return true;
  return booking.studentId.toString() === viewer.id || booking.teacherId.toString() === viewer.id;
}
