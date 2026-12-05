// Where a lesson's session notes are read, so the notes email can link
// straight to the card and the card can open itself when it is linked to.

/** The notes of a class. */
export type NotesSource = { classId: string };

/** The page anchor of a notes card. */
export function notesAnchor(source: NotesSource): string {
  return `notes-class-${source.classId}`;
}

/** The dashboard page (without locale) that lists this notes card for a role. */
export function notesPagePath(role: "teacher" | "student", source: NotesSource): string {
  return `/dashboard/${role}/classes#${notesAnchor(source)}`;
}
