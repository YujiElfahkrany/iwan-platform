"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AgoraRTC, {
  AgoraRTCProvider,
  LocalAudioTrack,
  LocalVideoTrack,
  RemoteUser,
  useIsConnected,
  useJoin,
  useLocalCameraTrack,
  useLocalMicrophoneTrack,
  usePublish,
  useRemoteUsers,
  type VideoPlayerConfig,
} from "agora-rtc-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  PhoneOff,
  Captions as CaptionsIcon,
  Disc,
  Square,
  Camera,
  Loader2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { deviceToTurnOff, mustLeaveRoom, type CaptionMessage, type PlatformLocale, type RoomMessage } from "@/lib/captions";
import type { DrawMessage, Mark } from "@/lib/annotations";
import { groupParticipants } from "@/lib/screenShare";
import { arrangeTiles, gridColumns } from "@/lib/roomLayout";
import { useScreenShare } from "./useScreenShare";
import { useAnnotations } from "./useAnnotations";
import { ScreenTile } from "./ScreenTile";
import { captureScreenFrame } from "./captureScreenFrame";
import { useRtmChannel } from "./useRtmChannel";
import { useCaptions } from "./useCaptions";
import { CaptionsOverlay } from "./CaptionsOverlay";
import { CaptionsMenu, readStoredSpokenLocale } from "./CaptionsMenu";
import { useSessionRecorder, type CompositeSources } from "./useSessionRecorder";
import RecordingIndicator from "./RecordingIndicator";
import { useTranscriptSaver } from "./useTranscriptSaver";
import { usePresenceHeartbeat } from "./usePresenceHeartbeat";
import { useRoomPeople } from "./useRoomPeople";
import { ConfirmButton } from "./ConfirmButton";
import { TileFrame, type TileModeration } from "./TileFrame";

export interface AgoraRoomProps {
  appId: string;
  channel: string;
  token: string;
  rtmToken: string;
  uid: string;
  bookingId: string;
  displayName: string;
  leaveHref: string;
  isTeacher: boolean;
  /** The booking's teacher id — only their recording signal is trusted. */
  teacherUid: string;
  isClass: boolean;
}

// "contain" shows the whole frame (letterboxed) instead of the SDK default
// "cover", which fills the tile by cropping — unusable for screen shares.
const REMOTE_VIDEO_CONFIG: VideoPlayerConfig = { fit: "contain" };
// A shared screen is never mirrored: mirrored text reads backwards.
const SCREEN_VIDEO_CONFIG: VideoPlayerConfig = { fit: "contain", mirror: false };
// The corner camera fills its small window; bars would waste most of it.
const REMOTE_INSET_CONFIG: VideoPlayerConfig = { fit: "cover" };
const LOCAL_INSET_CONFIG: VideoPlayerConfig = { fit: "cover", mirror: true };
// The camera preview is mirrored, which is how people expect to see themselves.
const LOCAL_CAMERA_CONFIG: VideoPlayerConfig = { fit: "contain", mirror: true };
const NO_STROKES: readonly Mark[] = [];

/**
 * The raw media track behind an Agora track, or null if it cannot be read.
 *
 * A participant who has left can linger in the room list with a track object
 * that was never subscribed, and asking that object for its media track throws.
 * The recording must not die because one tile is in a strange state, so a
 * failure here just means "no picture from them".
 */
function safeMediaTrack(
  track: { getMediaStreamTrack: () => MediaStreamTrack } | null | undefined
): MediaStreamTrack | null {
  if (!track) return null;
  try {
    return track.getMediaStreamTrack();
  } catch (err) {
    console.error("recording: could not read a participant's media track", err);
    return null;
  }
}

export default function AgoraRoom(props: AgoraRoomProps) {
  const client = useMemo(
    () => AgoraRTC.createClient({ mode: "rtc", codec: "vp8" }),
    []
  );
  return (
    <AgoraRTCProvider client={client}>
      <Room {...props} />
    </AgoraRTCProvider>
  );
}

function Room({
  appId,
  channel,
  token,
  rtmToken,
  uid,
  bookingId,
  displayName,
  leaveHref,
  isTeacher,
  teacherUid,
  isClass,
}: AgoraRoomProps) {
  const router = useRouter();
  const t = useTranslations("session");
  const tCaptions = useTranslations("captions");
  const viewerLocale = useLocale() as PlatformLocale;
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  // null = still detecting devices
  const [hasMic, setHasMic] = useState<boolean | null>(null);
  const [hasCamera, setHasCamera] = useState<boolean | null>(null);

  // Only ask the SDK to open devices that actually exist — otherwise it
  // throws DEVICE_NOT_FOUND on machines without a camera/mic
  useEffect(() => {
    let cancelled = false;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        if (cancelled) return;
        setHasMic(devices.some((d) => d.kind === "audioinput"));
        setHasCamera(devices.some((d) => d.kind === "videoinput"));
      })
      .catch(() => {
        if (cancelled) return;
        setHasMic(false);
        setHasCamera(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useJoin({ appid: appId, channel, token, uid });
  const isConnected = useIsConnected();
  usePresenceHeartbeat(bookingId, isConnected);

  const { localMicrophoneTrack, error: micError } = useLocalMicrophoneTrack(micOn && hasMic === true);
  const { localCameraTrack, error: cameraError } = useLocalCameraTrack(cameraOn && hasCamera === true);

  // The camera connection sends the microphone and the camera only. A shared
  // screen travels over a second connection (see useScreenShare), so sharing
  // no longer takes the camera away.
  usePublish([localMicrophoneTrack, localCameraTrack]);

  const remoteUsers = useRemoteUsers();
  // One entry per person: their camera and, while they share, their screen.
  const participants = groupParticipants(remoteUsers, uid);
  const people = useRoomPeople(
    bookingId,
    participants.map((person) => person.id),
  );
  const nameOf = (id: string) => people[id]?.name ?? t("participant");
  const avatarOf = (id: string) => people[id]?.avatar ?? null;
  // Each viewer pins one tile on their own screen; nothing goes to the room.
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const togglePin = (id: string) => setPinnedId((current) => (current === id ? null : id));

  // --- Pen drawings on shared screens ------------------------------------
  const annotations = useAnnotations(uid);
  const ingestDrawing = annotations.ingest;
  // The recorder reads the drawings for every frame, outside React's renders.
  const strokesRef = useRef(annotations.strokes);
  useEffect(() => {
    strokesRef.current = annotations.strokes;
  }, [annotations.strokes]);

  // --- Captions -----------------------------------------------------------
  // Speech is transcribed from the start so every lesson gets its AI notes;
  // the captions themselves stay off the screen until someone turns them on.
  // The notice below tells everyone, and the captions menu turns it off.
  const [showCaptions, setShowCaptions] = useState(false);
  const [transcribing, setTranscribing] = useState(true);
  const [transcribeNoticeOpen, setTranscribeNoticeOpen] = useState(true);
  const [captionsMenuOpen, setCaptionsMenuOpen] = useState(false);
  const [spokenLocale, setSpokenLocale] = useState<PlatformLocale>(() =>
    readStoredSpokenLocale(viewerLocale)
  );
  // Someone else started recording: the badge appears the moment their message
  // arrives, while RecordingIndicator's polling covers people who joined later.
  const [remoteRecording, setRemoteRecording] = useState(false);

  // Captions need `publish` from the RTM channel, and the channel needs to hand
  // incoming captions back — this ref breaks that circle.
  const ingestRef = useRef<((publisher: string, msg: CaptionMessage) => void) | null>(null);
  // Leaving has to stop a running recording first, and the recorder is created
  // further down, after the message handler that needs to call this.
  const forcedOutRef = useRef<((reason: "ended" | "removed") => void) | null>(null);

  const handleRoomMessage = useCallback(
    (publisherId: string, msg: RoomMessage) => {
      if (msg.type === "recording") {
        // Only the teacher records, so only their signal counts — otherwise any
        // participant could clear the badge and hide that recording is running.
        if (publisherId === teacherUid) setRemoteRecording(msg.active);
        return;
      }
      if (msg.type === "moderation") {
        if (mustLeaveRoom(msg, publisherId, teacherUid, uid)) {
          forcedOutRef.current?.(msg.op === "end" ? "ended" : "removed");
          return;
        }
        const device = deviceToTurnOff(msg, publisherId, teacherUid, uid);
        if (device === "mic") {
          setMicOn(false);
          toast.info(t("muted_by_teacher"));
        } else if (device === "camera") {
          setCameraOn(false);
          toast.info(t("camera_off_by_teacher"));
        }
        return;
      }
      if (msg.type === "draw") {
        // Our own strokes are already on screen; the channel echoes them back.
        if (publisherId !== uid) ingestDrawing(publisherId, msg);
        return;
      }
      // Own captions are rendered locally without a round-trip, so echoing our
      // own publisher id back in would show every line twice.
      if (publisherId === uid) return;
      ingestRef.current?.(publisherId, msg);
    },
    [uid, teacherUid, ingestDrawing, t]
  );

  const { publish, connected: roomChannelUp, failed: rtmFailed } = useRtmChannel({
    appId,
    channel,
    uid,
    rtmToken,
    bookingId,
    onMessage: handleRoomMessage,
  });

  const applyDrawing = annotations.apply;
  const broadcastDrawing = useCallback((msg: DrawMessage) => publish(msg), [publish]);

  // Drawings belong to one share: a new share starts on a clean picture, here
  // and for everybody else.
  const clearOwnDrawings = useCallback(() => {
    const msg: DrawMessage = { v: 1, type: "draw", screen: uid, op: "clear" };
    applyDrawing(msg);
    broadcastDrawing(msg);
  }, [uid, applyDrawing, broadcastDrawing]);

  const {
    screenTrack,
    error: screenError,
    toggle: toggleScreenShare,
  } = useScreenShare({ appId, channel, bookingId, onStarted: clearOwnDrawings });
  const screenOn = screenTrack !== null;

  // Everyone who has not turned transcription off adds to the lesson's transcript.
  const { recordLine } = useTranscriptSaver({ bookingId, enabled: transcribing });

  const { captions, ingest, sttSupported, sttDenied, translatorStatus } = useCaptions({
    publish,
    displayName,
    micOn,
    viewerLocale,
    spokenLocale,
    transcribing,
    onFinalLine: recordLine,
  });
  useEffect(() => {
    ingestRef.current = ingest;
  }, [ingest]);

  // --- Recording ----------------------------------------------------------
  const recorder = useSessionRecorder({
    bookingId,
    // Read fresh on every sync tick, so joins/leaves, a screen share starting or
    // ending, and mic mute all reach the recording without extra plumbing.
    getSources: (): CompositeSources => ({
      video: [
        screenTrack
          ? {
              track: safeMediaTrack(screenTrack),
              label: `${displayName} (${t("you")}) — ${t("sharing_screen")}`,
              inset: cameraOn ? safeMediaTrack(localCameraTrack) : null,
              getStrokes: () => strokesRef.current[uid] ?? NO_STROKES,
            }
          : { track: safeMediaTrack(localCameraTrack), label: `${displayName} (${t("you")})` },
        ...participants.map((person) =>
          person.screen
            ? {
                track: safeMediaTrack(person.screen.videoTrack),
                label: `${nameOf(person.id)} — ${t("sharing_screen")}`,
                inset: safeMediaTrack(person.camera?.videoTrack),
                getStrokes: () => strokesRef.current[person.id] ?? NO_STROKES,
              }
            : { track: safeMediaTrack(person.camera?.videoTrack), label: nameOf(person.id) },
        ),
      ],
      audio: [
        // Muting only stops what is published, so the recording has to drop the
        // mic explicitly or it would capture speech the room never heard.
        micOn ? safeMediaTrack(localMicrophoneTrack) : null,
        ...remoteUsers.map((user) => safeMediaTrack(user.audioTrack)),
      ].filter((track): track is MediaStreamTrack => track !== null),
    }),
  });

  const isRecording = recorder.state === "recording" || recorder.state === "stopping";

  // --- Screenshot into the class notes -----------------------------------
  // Only the teacher's shared screen can be kept, so the button works only
  // while that screen is up: our own share for the teacher, theirs for others.
  const teacherScreen = isTeacher
    ? screenTrack
    : (participants.find((person) => person.id === teacherUid)?.screen?.videoTrack ?? null);
  const [savingScreenshot, setSavingScreenshot] = useState(false);

  async function takeScreenshot() {
    const track = safeMediaTrack(teacherScreen);
    if (!track || savingScreenshot) return;
    setSavingScreenshot(true);
    try {
      const picture = await captureScreenFrame(track, strokesRef.current[teacherUid] ?? NO_STROKES);
      const form = new FormData();
      form.set("bookingId", bookingId);
      form.set("file", picture, "screenshot.jpg");
      const res = await fetch("/api/session-screenshots", { method: "POST", body: form });
      if (!res.ok) throw new Error(`Screenshot upload failed: ${res.status}`);
      toast.success(t("screenshot_saved"));
    } catch (err) {
      console.error(err);
      toast.error(t("screenshot_failed"));
    } finally {
      setSavingScreenshot(false);
    }
  }

  // Tell the room whenever our recording starts or stops.
  const publishedRecording = useRef<boolean | null>(null);
  useEffect(() => {
    if (!isTeacher) return;
    const active = recorder.state === "recording";
    if (publishedRecording.current === active) return;
    publishedRecording.current = active;
    publish({ v: 1, type: "recording", active });
  }, [isTeacher, recorder.state, publish]);

  async function leave() {
    // Finish the upload before navigating away, so the last part isn't lost.
    if (isRecording) await recorder.stop();
    router.push(leaveHref);
  }

  // The teacher closed the room or sent us out: say why, then leave as usual.
  useEffect(() => {
    forcedOutRef.current = (reason) => {
      toast.info(t(reason === "ended" ? "ended_by_teacher" : "removed_by_teacher"));
      void leave();
    };
  });

  // Ending and removing travel as room messages, so the teacher gets these
  // controls only while the room channel is up: a button that silently does
  // nothing would be worse than none.
  const canModerate = isTeacher && roomChannelUp;

  function endForEveryone() {
    publish({ v: 1, type: "moderation", op: "end" });
    void leave();
  }

  function moderationFor(person: (typeof participants)[number]): TileModeration | null {
    if (!canModerate) return null;
    return {
      micOn: person.camera?.hasAudio === true,
      cameraOn: person.camera?.hasVideo === true,
      onMuteMic: () => publish({ v: 1, type: "moderation", op: "mute-mic", target: person.id }),
      onCameraOff: () => publish({ v: 1, type: "moderation", op: "camera-off", target: person.id }),
      onRemove: () => publish({ v: 1, type: "moderation", op: "remove", target: person.id }),
    };
  }

  const layout = arrangeTiles([uid, ...participants.map((person) => person.id)], pinnedId);
  const columns = gridColumns(layout.others.length);
  // One container for both views, so switching never remounts the players.
  const containerClass = layout.pinned
    ? "h-full flex flex-wrap content-start gap-2 overflow-y-auto"
    : `h-full grid ${columns === 1 ? "grid-cols-1" : columns === 2 ? "grid-cols-2" : "grid-cols-3"} auto-rows-fr gap-2`;
  const tileClass = (id: string) =>
    !layout.pinned ? "" : id === layout.pinned ? "order-first basis-full h-[calc(100%-7.5rem)]" : "h-28 w-40 shrink-0";

  return (
    <div className="h-full flex flex-col gap-2">
      {/* Video area — the relative parent that captions and the badge sit over */}
      <div className="relative flex-1 min-h-0">
        <div className={containerClass}>
          <TileFrame
            key={uid}
            name={`${displayName} (${t("you")})${screenOn ? ` — ${t("sharing_screen")}` : ""}`}
            avatarName={displayName}
            avatar={avatarOf(uid)}
            // A shared screen fills the tile, so the photo is only for a bare camera tile.
            cameraOff={!screenOn && (!cameraOn || hasCamera === false || Boolean(cameraError))}
            micOff={!micOn}
            pinned={layout.pinned === uid}
            onTogglePin={() => togglePin(uid)}
            moderation={null}
            className={tileClass(uid)}
          >
            {screenTrack ? (
              <ScreenTile
                owner={uid}
                screen={
                  <LocalVideoTrack track={screenTrack} play videoPlayerConfig={SCREEN_VIDEO_CONFIG} className="h-full w-full" />
                }
                camera={
                  <LocalVideoTrack
                    track={localCameraTrack}
                    play={cameraOn}
                    disabled={!cameraOn}
                    videoPlayerConfig={LOCAL_INSET_CONFIG}
                    className="h-full w-full"
                  />
                }
                cameraVisible={cameraOn && hasCamera === true}
                strokes={annotations.strokes[uid] ?? NO_STROKES}
                apply={applyDrawing}
                broadcast={broadcastDrawing}
              />
            ) : (
              <LocalVideoTrack
                track={localCameraTrack}
                play={cameraOn}
                disabled={!cameraOn}
                videoPlayerConfig={LOCAL_CAMERA_CONFIG}
                className="h-full w-full"
              />
            )}
            {/* Not rendered — applies mic mute (disabled) without playing our own audio */}
            <LocalAudioTrack track={localMicrophoneTrack} play={false} disabled={!micOn} />
          </TileFrame>
          {participants.map((person) => (
            <TileFrame
              key={person.id}
              name={`${nameOf(person.id)}${person.screen ? ` — ${t("sharing_screen")}` : ""}`}
              avatarName={nameOf(person.id)}
              avatar={avatarOf(person.id)}
              cameraOff={!person.screen && person.camera?.hasVideo !== true}
              micOff={person.camera?.hasAudio !== true}
              pinned={layout.pinned === person.id}
              onTogglePin={() => togglePin(person.id)}
              moderation={moderationFor(person)}
              className={tileClass(person.id)}
            >
              {person.screen ? (
                <ScreenTile
                  owner={person.id}
                  screen={
                    <RemoteUser
                      user={person.screen}
                      playAudio={false}
                      videoPlayerConfig={SCREEN_VIDEO_CONFIG}
                      className="h-full w-full"
                    />
                  }
                  camera={
                    person.camera && (
                      <RemoteUser user={person.camera} videoPlayerConfig={REMOTE_INSET_CONFIG} className="h-full w-full" />
                    )
                  }
                  cameraVisible={person.camera?.hasVideo === true}
                  strokes={annotations.strokes[person.id] ?? NO_STROKES}
                  apply={applyDrawing}
                  broadcast={broadcastDrawing}
                />
              ) : (
                person.camera && (
                  <RemoteUser user={person.camera} videoPlayerConfig={REMOTE_VIDEO_CONFIG} className="h-full w-full" />
                )
              )}
            </TileFrame>
          ))}
        </div>

        <RecordingIndicator
          bookingId={bookingId}
          localActive={isTeacher ? isRecording : remoteRecording}
          poll={!isTeacher}
        />
        {showCaptions && <CaptionsOverlay captions={captions} viewerLocale={viewerLocale} />}
      </div>

      {transcribing && transcribeNoticeOpen && (
        <div className="mx-auto flex max-w-xl items-start gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm text-white/80">
          <CaptionsIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1 break-words leading-relaxed">{tCaptions("notice")}</p>
          <button
            type="button"
            onClick={() => setTranscribeNoticeOpen(false)}
            aria-label={tCaptions("notice_dismiss")}
            title={tCaptions("notice_dismiss")}
            className="shrink-0 rounded p-0.5 text-white/60 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {!isConnected && (
        <p className="text-center text-white/50 text-sm">{t("connecting")}</p>
      )}
      {(hasMic === false || hasCamera === false || micError || cameraError || screenError) && (
        <p className="text-center text-amber-400 text-sm px-4 break-words">
          {[
            (hasMic === false || micError) && t("mic_unavailable"),
            (hasCamera === false || cameraError) && t("camera_unavailable"),
            screenError && t("screen_failed"),
          ]
            .filter(Boolean)
            .join(" · ")}
          . {t("check_devices")}
        </p>
      )}
      {recorder.error && (
        <p className="text-center text-red-400 text-sm px-4 break-words">
          {t("recording_error")}{" "}
          {/* The reason itself is untranslated on purpose: it is diagnostic, and
              a teacher who reports it saves us a DevTools session. */}
          <span className="text-red-400/70 text-xs">({recorder.error})</span>
        </p>
      )}

      {/* Controls */}
      {/* `relative` here (not on the button) is what lets the captions panel
          centre over the whole row instead of hanging off the screen edge. */}
      <div className="relative flex flex-wrap items-center justify-center gap-3 py-2">
        <ControlButton
          active={micOn}
          onClick={() => setMicOn((v) => !v)}
          label={micOn ? t("mic_mute") : t("mic_unmute")}
        >
          {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
        </ControlButton>
        <ControlButton
          active={cameraOn}
          onClick={() => setCameraOn((v) => !v)}
          label={cameraOn ? t("camera_off") : t("camera_on")}
        >
          {cameraOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
        </ControlButton>
        <ControlButton
          active={!screenOn}
          onClick={toggleScreenShare}
          label={screenOn ? t("stop_share_screen") : t("share_screen")}
        >
          <MonitorUp className="h-5 w-5" />
        </ControlButton>

        {/* Notes exist for group classes only, so the button does too */}
        {isClass && (
          <ControlButton
            active
            disabled={!teacherScreen || savingScreenshot}
            onClick={() => void takeScreenshot()}
            label={teacherScreen ? t("screenshot") : t("screenshot_needs_share")}
          >
            {savingScreenshot ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
          </ControlButton>
        )}

        {/* Captions: one button opens the settings panel above the row */}
        <div>
          <ControlButton
            active={!transcribing}
            onClick={() => setCaptionsMenuOpen((open) => !open)}
            label={tCaptions("title")}
          >
            <CaptionsIcon className="h-5 w-5" />
          </ControlButton>
          <CaptionsMenu
            open={captionsMenuOpen}
            onClose={() => setCaptionsMenuOpen(false)}
            showCaptions={showCaptions}
            onToggleShow={() => setShowCaptions((v) => !v)}
            transcribing={transcribing}
            onToggleTranscribe={() => setTranscribing((v) => !v)}
            spokenLocale={spokenLocale}
            onSpokenLocaleChange={setSpokenLocale}
            sttSupported={sttSupported}
            sttDenied={sttDenied}
            translatorStatus={translatorStatus}
            rtmFailed={rtmFailed}
          />
        </div>

        {/* Recording is the teacher's decision, and only where the browser can do it */}
        {isTeacher && recorder.supported && (
          <ControlButton
            active={!isRecording}
            onClick={() => (isRecording ? void recorder.stop() : recorder.start())}
            label={isRecording ? t("record_stop") : t("record_start")}
          >
            {isRecording ? <Square className="h-5 w-5" /> : <Disc className="h-5 w-5" />}
          </ControlButton>
        )}

        <button
          onClick={() => void leave()}
          aria-label={t("leave")}
          className="h-11 w-11 flex items-center justify-center rounded-full bg-red-600 hover:bg-red-500 text-white transition-colors"
        >
          <PhoneOff className="h-5 w-5" />
        </button>

        {canModerate && (
          <ConfirmButton
            label={t("end_for_all")}
            confirmLabel={t("end_for_all_confirm")}
            onConfirm={endForEveryone}
            showLabel
            className="h-11 min-w-11 bg-red-800 hover:bg-red-700"
          >
            <PhoneOff className="h-5 w-5 shrink-0" />
          </ConfirmButton>
        )}
      </div>
    </div>
  );
}

function ControlButton({
  active,
  disabled = false,
  onClick,
  label,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`h-11 w-11 flex items-center justify-center rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
        active
          ? "bg-white/10 hover:bg-white/20 text-white"
          : "bg-white text-slate-900 hover:bg-white/80"
      }`}
    >
      {children}
    </button>
  );
}
