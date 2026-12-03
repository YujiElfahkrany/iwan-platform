// Where a lesson's session notes are read, so the notes email can link
// straight to the card and the card can open itself when it is linked to.

/** The notes of a group class, or of a 1-on-1 lesson (one booking). */
export type NotesSource = { classId: string } | { bookingId: string };

/** The page anchor of a notes card. */
export function notesAnchor(source: NotesSource): string {
  return "classId" in source ? `notes-class-${source.classId}` : `notes-booking-${source.bookingId}`;
}

/** The dashboard page (without locale) that lists this notes card for a role. */
export function notesPagePath(role: "teacher" | "student", source: NotesSource): string {
  const page = "classId" in source ? "classes" : "bookings";
  return `/dashboard/${role}/${page}#${notesAnchor(source)}`;
}
