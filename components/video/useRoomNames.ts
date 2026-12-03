"use client";

import { useEffect, useRef, useState } from "react";
import type { RoomNames } from "@/lib/sessionRoster";

async function fetchNames(bookingId: string): Promise<RoomNames> {
  const res = await fetch("/api/agora/roster", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bookingId }),
  });
  if (!res.ok) throw new Error(`roster request failed (${res.status})`);
  const data: { names: RoomNames } = await res.json();
  return data.names;
}

/**
 * Names of the people in the room, keyed by user id.
 *
 * Loaded on joining, and again whenever someone appears whose name we do not
 * know yet (a student who enrolled after we joined). Each unknown id triggers
 * at most one reload, so a visitor who is not on the roster (an admin
 * supervising) cannot make the room ask over and over.
 */
export function useRoomNames(bookingId: string, presentIds: readonly string[]): RoomNames {
  const [names, setNames] = useState<RoomNames>({});
  const namesRef = useRef<RoomNames>({});
  const asked = useRef(new Set<string>());
  const loadedOnce = useRef(false);
  // A stable key: the effect must re-run when the people present change, not
  // on every render's new array.
  const presentKey = [...presentIds].sort().join(",");

  useEffect(() => {
    const ids = presentKey ? presentKey.split(",") : [];
    const unknown = ids.filter((id) => !(id in namesRef.current) && !asked.current.has(id));
    if (loadedOnce.current && unknown.length === 0) return;
    loadedOnce.current = true;
    for (const id of unknown) asked.current.add(id);
    // Not cancelled when the people present change: a later run may skip the
    // request, and this answer is still the newest one.
    fetchNames(bookingId)
      .then((loaded) => {
        namesRef.current = loaded;
        setNames(loaded);
      })
      .catch((err) => {
        // Names are a label only: without them tiles show a generic one.
        console.error(err);
      });
  }, [bookingId, presentKey]);

  return names;
}
