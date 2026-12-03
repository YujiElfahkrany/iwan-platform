"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { MicOff, Pin, PinOff, UserX, VideoOff } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ConfirmButton } from "./ConfirmButton";

/** What the teacher can do to one student's tile. */
export interface TileModeration {
  micOn: boolean;
  cameraOn: boolean;
  onMuteMic: () => void;
  onCameraOff: () => void;
  onRemove: () => void;
}

const SMALL_BUTTON =
  "h-8 min-w-8 flex items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80 disabled:opacity-40 disabled:cursor-not-allowed";

/**
 * One person's tile: their video (or their photo while the camera is off),
 * their name, whether their microphone is off, a pin button for everybody,
 * and the teacher's controls on a student.
 */
export function TileFrame({
  name,
  avatarName,
  avatar,
  cameraOff,
  micOff,
  pinned,
  onTogglePin,
  moderation,
  className,
  children,
}: {
  name: string;
  /** The bare name, for the photo's first-letter fallback. */
  avatarName: string;
  avatar: string | null;
  cameraOff: boolean;
  micOff: boolean;
  pinned: boolean;
  onTogglePin: () => void;
  /** Present only on a student's tile seen by the teacher. */
  moderation: TileModeration | null;
  className: string;
  children: ReactNode;
}) {
  const t = useTranslations("session");
  return (
    <div className={`relative rounded-xl overflow-hidden bg-[#221d17] ${className}`}>
      {children}
      {/* Covers the black video while the camera is off; the players stay
          mounted underneath because they also play the person's sound. */}
      {cameraOff && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#221d17]">
          {/* Sized by height with a square ratio: a percentage size would take
              its width from the tile's width and come out oval. The paper
              circle sits behind the transparent profile icons. */}
          <Avatar className="aspect-square h-[min(50%,8rem)] w-auto bg-paper ring-2 ring-gilt/80 ring-offset-4 ring-offset-[#221d17] after:hidden">
            {avatar && <AvatarImage src={avatar} alt="" />}
            <AvatarFallback className="bg-burgundy text-paper text-[clamp(1rem,4vw,2.5rem)]">
              {avatarName.trim().charAt(0).toUpperCase() || "?"}
            </AvatarFallback>
          </Avatar>
        </div>
      )}
      <span className="absolute bottom-2 start-2 z-20 flex max-w-[calc(100%-1rem)] items-center gap-1 px-2 py-0.5 rounded bg-black/50 text-white text-xs">
        {micOff && <MicOff className="h-3 w-3 shrink-0 text-red-400" aria-label={t("mic_off_label")} />}
        <span className="truncate">{name}</span>
      </span>
      {/* Above the name, so a long name never runs under the buttons. */}
      <div className="absolute bottom-8 end-2 z-20 flex flex-wrap justify-end gap-1">
        <button
          onClick={onTogglePin}
          aria-label={pinned ? t("unpin") : t("pin")}
          title={pinned ? t("unpin") : t("pin")}
          className={SMALL_BUTTON}
        >
          {pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
        </button>
        {moderation && (
          <>
            <button
              onClick={moderation.onMuteMic}
              disabled={!moderation.micOn}
              aria-label={t("mute_participant")}
              title={t("mute_participant")}
              className={`${SMALL_BUTTON} hover:bg-red-600`}
            >
              <MicOff className="h-4 w-4" />
            </button>
            <button
              onClick={moderation.onCameraOff}
              disabled={!moderation.cameraOn}
              aria-label={t("camera_off_participant")}
              title={t("camera_off_participant")}
              className={`${SMALL_BUTTON} hover:bg-red-600`}
            >
              <VideoOff className="h-4 w-4" />
            </button>
            <ConfirmButton
              label={t("remove_participant")}
              confirmLabel={t("remove_participant_confirm")}
              onConfirm={moderation.onRemove}
              className="h-8 min-w-8 bg-black/60 hover:bg-red-600"
            >
              <UserX className="h-4 w-4 shrink-0" />
            </ConfirmButton>
          </>
        )}
      </div>
    </div>
  );
}
