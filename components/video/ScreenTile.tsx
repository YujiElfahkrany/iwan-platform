import type { ReactNode } from "react";
import type { DrawMessage, Stroke } from "@/lib/annotations";
import { AnnotationLayer, SCREEN_VIDEO_ATTR } from "./AnnotationLayer";

/**
 * What a tile shows while its owner shares a screen: the screen across the
 * tile, the pen layer over it, and the owner's camera as a small window in
 * the top-left corner.
 */
export function ScreenTile({
  owner,
  screen,
  camera,
  cameraVisible,
  strokes,
  apply,
  broadcast,
}: {
  /** Id of the user sharing. */
  owner: string;
  screen: ReactNode;
  camera: ReactNode;
  /** False while the owner's camera is off: the window is hidden, but the
   *  player stays mounted because it also plays the owner's sound. */
  cameraVisible: boolean;
  strokes: readonly Stroke[];
  apply: (msg: DrawMessage) => void;
  broadcast: (msg: DrawMessage) => void;
}) {
  return (
    <>
      <div {...{ [SCREEN_VIDEO_ATTR]: "" }} className="h-full w-full">
        {screen}
      </div>
      <AnnotationLayer screenOwner={owner} strokes={strokes} apply={apply} broadcast={broadcast} />
      {/* Physically top left in every language, so it never moves when the
          language changes and never meets the pen tools on the right. */}
      <div
        className={
          cameraVisible
            ? "absolute top-2 left-2 z-20 aspect-[4/3] w-1/5 min-w-24 max-w-56 overflow-hidden rounded-md border border-white/40 bg-black shadow-lg"
            : "hidden"
        }
      >
        {camera}
      </div>
    </>
  );
}
