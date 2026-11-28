"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AgoraRTC, { type IAgoraRTCClient, type ILocalVideoTrack } from "agora-rtc-react";
import { SCREEN_ENCODER_CONFIG } from "@/lib/screenShare";

interface ShareSession {
  client: IAgoraRTCClient;
  track: ILocalVideoTrack;
}

async function fetchScreenCredentials(bookingId: string): Promise<{ token: string; uid: string }> {
  const res = await fetch("/api/agora/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bookingId, screen: true }),
  });
  if (!res.ok) throw new Error(`screen token request failed (${res.status})`);
  return res.json();
}

async function endSession(session: ShareSession): Promise<void> {
  // Closing the track is what removes the browser's "sharing your screen" bar.
  session.track.close();
  try {
    await session.client.leave();
  } catch (err) {
    console.error("screen share: could not leave the room cleanly", err);
  }
}

/**
 * Shares the screen over a second connection to the room, so the camera keeps
 * being sent over the first one.
 *
 * `onStarted` runs once the screen is live for everybody.
 */
export function useScreenShare({
  appId,
  channel,
  bookingId,
  onStarted,
}: {
  appId: string;
  channel: string;
  bookingId: string;
  onStarted: () => void;
}) {
  const [screenTrack, setScreenTrack] = useState<ILocalVideoTrack | null>(null);
  const [error, setError] = useState(false);
  const sessionRef = useRef<ShareSession | null>(null);
  const starting = useRef(false);
  const unmounted = useRef(false);
  const onStartedRef = useRef(onStarted);
  useEffect(() => {
    onStartedRef.current = onStarted;
  }, [onStarted]);

  const stop = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = null;
    setScreenTrack(null);
    await endSession(session);
  }, []);

  const start = useCallback(async () => {
    if (starting.current || sessionRef.current) return;
    starting.current = true;
    const client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
    let track: ILocalVideoTrack | null = null;
    try {
      // The picker first: browsers only open it straight from the click, and
      // waiting for the token before asking would lose that permission.
      track = await AgoraRTC.createScreenVideoTrack({ encoderConfig: SCREEN_ENCODER_CONFIG }, "disable");
      const { token, uid } = await fetchScreenCredentials(bookingId);
      await client.join(appId, channel, token, uid);
      await client.publish(track);

      const session: ShareSession = { client, track };
      if (unmounted.current) {
        // The user left the room while the share was being set up.
        await endSession(session);
        return;
      }
      sessionRef.current = session;
      // Ended from the browser's own "stop sharing" bar.
      track.on("track-ended", () => void stop());
      setScreenTrack(track);
      setError(false);
      onStartedRef.current();
    } catch (err) {
      if (track) await endSession({ client, track });
      // PERMISSION_DENIED means the user dismissed the picker — not an error.
      if ((err as { code?: string }).code !== "PERMISSION_DENIED") {
        console.error("screen share: could not start", err);
        setError(true);
      }
    } finally {
      starting.current = false;
    }
  }, [appId, channel, bookingId, stop]);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      void stop();
    };
  }, [stop]);

  const toggle = useCallback(() => void (sessionRef.current ? stop() : start()), [start, stop]);

  return { screenTrack, error, toggle };
}
