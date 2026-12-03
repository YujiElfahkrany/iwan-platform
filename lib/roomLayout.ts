// How the video tiles are laid out when someone pins one. Each viewer pins on
// their own screen only; nothing is sent to the room.

export interface TileLayout {
  /** The tile shown large, or null for the plain grid. */
  pinned: string | null;
  /** Every other tile, in the room's order. */
  others: string[];
}

/**
 * Splits the tiles into the pinned one and the rest. A pin on someone who has
 * left the room is ignored, so the grid comes back by itself instead of
 * leaving an empty main area.
 */
export function arrangeTiles(tileIds: readonly string[], pinnedId: string | null): TileLayout {
  if (pinnedId === null || !tileIds.includes(pinnedId)) return { pinned: null, others: [...tileIds] };
  return { pinned: pinnedId, others: tileIds.filter((id) => id !== pinnedId) };
}

/** Grid columns for the unpinned view: one, two, then three across. */
export function gridColumns(tileCount: number): 1 | 2 | 3 {
  if (tileCount <= 1) return 1;
  return tileCount <= 4 ? 2 : 3;
}
