// Screen sharing next to the camera.
//
// One Agora connection can send a single video. To show a shared screen and
// the camera at once, the sharer's browser joins the room a second time under
// a second id that carries only the screen. This module owns that id scheme
// and how the room pairs the two connections back into one participant.

/** Appended to a user id to form the id of that user's screen connection.
 *  User ids are Mongo ids (hex), so the suffix can never be part of one. */
export const SCREEN_UID_SUFFIX = "-screen";

/** The picture sent for a shared screen. 720p next to a 480p camera keeps a
 *  viewer inside the same Agora price band as a lone 1080p screen. */
export const SCREEN_ENCODER_CONFIG = {
  width: 1280,
  height: 720,
  frameRate: 15,
  bitrateMax: 1500,
} as const;

export function screenUidFor(userId: string): string {
  return `${userId}${SCREEN_UID_SUFFIX}`;
}

/** The user a screen connection belongs to, or null for an ordinary id. */
export function screenOwner(uid: string | number): string | null {
  const id = String(uid);
  if (!id.endsWith(SCREEN_UID_SUFFIX)) return null;
  const owner = id.slice(0, -SCREEN_UID_SUFFIX.length);
  return owner.length > 0 ? owner : null;
}

export interface Participant<U> {
  /** The user's id, shared by their camera and screen connections. */
  id: string;
  camera: U | null;
  screen: U | null;
}

/**
 * Pairs the room's connections into people: one entry per user, holding their
 * camera connection and, while they share, their screen connection.
 *
 * Our own connections are left out: we draw ourselves from the local tracks,
 * and subscribing to our own screen would download what we are sending.
 * People keep the order in which they first appear in the list.
 */
export function groupParticipants<U extends { uid: string | number }>(
  users: readonly U[],
  selfId: string,
): Participant<U>[] {
  const byId = new Map<string, Participant<U>>();
  for (const user of users) {
    const owner = screenOwner(user.uid);
    const id = owner ?? String(user.uid);
    if (id === selfId) continue;
    let entry = byId.get(id);
    if (!entry) {
      entry = { id, camera: null, screen: null };
      byId.set(id, entry);
    }
    if (owner) entry.screen = user;
    else entry.camera = user;
  }
  return [...byId.values()];
}
