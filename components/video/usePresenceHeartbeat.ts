"use client";

import { useEffect } from "react";
import { PRESENCE_HEARTBEAT_MS } from "@/lib/presenceRules";

/**
 * Checks in with the session log once a minute while this call is open, so the
 * log knows how long the person stayed. Joining itself is logged when the room
 * token is issued; a failed check-in is only logged, since the next one closes
 * the gap unless the person has really gone.
 */
export function usePresenceHeartbeat(bookingId: string, connected: boolean) {
  useEffect(() => {
    if (!connected) return;
    const timer = setInterval(() => {
      fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId }),
      })
        .then((res) => {
          if (!res.ok) console.error(`presence check-in failed with ${res.status}`);
        })
        .catch((err) => console.error("presence check-in failed", err));
    }, PRESENCE_HEARTBEAT_MS);
    return () => clearInterval(timer);
  }, [bookingId, connected]);
}
