"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { Eraser, Pencil, Trash2, Type } from "lucide-react";
import {
  drawMarks,
  marksHitBy,
  toFramePoint,
  ERASER_RADIUS,
  MAX_POINTS_PER_MESSAGE,
  MAX_TEXT_LENGTH,
  PEN_COLORS,
  PEN_WIDTH,
  TEXT_SIZE,
  type DrawMessage,
  type FrameRect,
  type Point,
  type Mark,
} from "@/lib/annotations";
import { containRect } from "./recordingComposite";

/** Marks the element holding the shared screen's video, so the layer measures
 *  that picture and not the corner camera next to it. */
export const SCREEN_VIDEO_ATTR = "data-screen-video";

/** How often the points of a line in progress are sent to the room. The
 *  drawer sees their own line at once; this only sets how finely others see it
 *  grow. Every send counts against the room channel's monthly message
 *  allowance, so it is kept to about 7 a second while the pen is down. */
const SEND_INTERVAL_MS = 150;

type Tool = "pen" | "text" | "eraser" | null;

/** A text being typed: where it will sit, on the picture and in the tile. */
interface TextDraft {
  at: Point;
  left: number;
  top: number;
}

interface Frame {
  /** Size of the tile, in CSS pixels. */
  width: number;
  height: number;
  /** The part of the tile the shared picture covers. */
  rect: FrameRect;
}

function sameFrame(a: Frame | null, b: Frame | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.width === b.width && a.height === b.height &&
    a.rect.dx === b.rect.dx && a.rect.dy === b.rect.dy && a.rect.w === b.rect.w && a.rect.h === b.rect.h
  );
}

/**
 * Pen, text and eraser over a shared screen: paints everybody's marks on top
 * of the picture and turns this viewer's pointer and typing into new ones.
 *
 * Must sit inside the tile, next to an element marked with SCREEN_VIDEO_ATTR.
 */
export function AnnotationLayer({
  screenOwner,
  strokes,
  apply,
  broadcast,
}: {
  /** Id of the user whose screen this is. */
  screenOwner: string;
  strokes: readonly Mark[];
  /** Shows a drawing message on this screen right away. */
  apply: (msg: DrawMessage) => void;
  /** Sends a drawing message to everybody else. */
  broadcast: (msg: DrawMessage) => void;
}) {
  const t = useTranslations("session");
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [tool, setTool] = useState<Tool>(null);
  const [color, setColor] = useState<string>(PEN_COLORS[0]);
  const [draft, setDraft] = useState<TextDraft | null>(null);

  // Follow the picture: the tile changes size with the window and the grid,
  // the video element is created by the player a moment after the tile, and
  // the picture changes shape when the sharer picks another window.
  useEffect(() => {
    const host = hostRef.current;
    const tile = host?.parentElement;
    if (!host || !tile) return;
    let video: HTMLVideoElement | null = null;

    const measure = () => {
      const found = tile.querySelector<HTMLVideoElement>(`[${SCREEN_VIDEO_ATTR}] video`);
      if (found !== video) {
        video?.removeEventListener("resize", measure);
        video = found;
        video?.addEventListener("resize", measure);
      }
      const width = host.clientWidth;
      const height = host.clientHeight;
      const rect = containRect(video?.videoWidth ?? 0, video?.videoHeight ?? 0, width, height);
      const next = rect.w > 0 && rect.h > 0 ? { width, height, rect } : null;
      setFrame((prev) => (sameFrame(prev, next) ? prev : next));
    };

    const resizes = new ResizeObserver(measure);
    resizes.observe(host);
    const mutations = new MutationObserver(measure);
    mutations.observe(tile, { childList: true, subtree: true });
    measure();
    return () => {
      resizes.disconnect();
      mutations.disconnect();
      video?.removeEventListener("resize", measure);
    };
  }, []);

  // Repaint whenever the strokes or the picture's place in the tile change.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !frame) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(frame.width * ratio);
    canvas.height = Math.round(frame.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, frame.width, frame.height);
    drawMarks(ctx, strokes, frame.rect);
  }, [strokes, frame]);

  // --- drawing ---------------------------------------------------------------
  const strokesRef = useRef(strokes);
  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);

  const pressed = useRef(false);
  const strokeId = useRef("");
  const markCount = useRef(0);
  // The time makes an id unique even if this layer is created again mid-share.
  const nextMarkId = () => {
    markCount.current += 1;
    return `${Date.now().toString(36)}-${markCount.current}`;
  };
  const lastPoint = useRef<Point | null>(null);
  const unsent = useRef<Point[]>([]);
  const sendTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const base = { v: 1, type: "draw", screen: screenOwner } as const;
  const pointsMessage = (points: Point[]): DrawMessage => ({
    ...base,
    op: "points",
    id: strokeId.current,
    color,
    width: PEN_WIDTH,
    points,
  });

  function sendUnsent() {
    if (unsent.current.length === 0) return;
    broadcast(pointsMessage(unsent.current));
    unsent.current = [];
  }

  function stopSending() {
    if (sendTimer.current !== null) clearInterval(sendTimer.current);
    sendTimer.current = null;
  }
  useEffect(() => stopSending, []);

  function penTo(point: Point) {
    const last = lastPoint.current;
    if (last && last[0] === point[0] && last[1] === point[1]) return;
    lastPoint.current = point;
    apply(pointsMessage([point]));
    unsent.current.push(point);
    if (unsent.current.length >= MAX_POINTS_PER_MESSAGE) sendUnsent();
  }

  function eraseAt(point: Point, rect: FrameRect) {
    const ids = marksHitBy(strokesRef.current, point, ERASER_RADIUS, rect.w / rect.h);
    if (ids.length === 0) return;
    const msg: DrawMessage = { ...base, op: "erase", ids };
    apply(msg);
    broadcast(msg);
  }

  function act(e: PointerEvent<HTMLCanvasElement>) {
    if (!frame) return;
    const box = e.currentTarget.getBoundingClientRect();
    const point = toFramePoint(e.clientX - box.left, e.clientY - box.top, frame.rect);
    if (tool === "pen") penTo(point);
    else if (tool === "eraser") eraseAt(point, frame.rect);
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    if (!tool || !frame || e.button !== 0) return;
    if (tool === "text") {
      // A press opens a box to type in at that spot; nothing is drawn yet.
      const box = e.currentTarget.getBoundingClientRect();
      const at = toFramePoint(e.clientX - box.left, e.clientY - box.top, frame.rect);
      setDraft({ at, left: frame.rect.dx + at[0] * frame.rect.w, top: frame.rect.dy + at[1] * frame.rect.h });
      // Keep the press from taking the focus the box is about to get.
      e.preventDefault();
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    pressed.current = true;
    if (tool === "pen") {
      strokeId.current = nextMarkId();
      lastPoint.current = null;
      sendTimer.current = setInterval(sendUnsent, SEND_INTERVAL_MS);
    }
    act(e);
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (pressed.current) act(e);
  }

  function onPointerEnd() {
    if (!pressed.current) return;
    pressed.current = false;
    stopSending();
    sendUnsent();
  }

  /** Places the typed text, or drops the box when it is empty. Runs on Enter
   *  and when the box loses focus; closing the box first makes the second of
   *  those two a no-op. */
  function commitText(value: string) {
    if (!draft) return;
    setDraft(null);
    const text = value.trim();
    if (text.length === 0) return;
    const msg: DrawMessage = { ...base, op: "text", id: nextMarkId(), color, size: TEXT_SIZE, at: draft.at, text };
    apply(msg);
    broadcast(msg);
  }

  function pickTool(next: Exclude<Tool, null>) {
    setDraft(null);
    setTool(tool === next ? null : next);
  }

  function clearAll() {
    const msg: DrawMessage = { ...base, op: "clear" };
    apply(msg);
    broadcast(msg);
  }

  const toolButton = (active: boolean) =>
    `h-8 w-8 flex items-center justify-center rounded-full transition-colors ${
      active ? "bg-white text-slate-900" : "text-white hover:bg-white/20"
    }`;

  return (
    <div ref={hostRef} className="absolute inset-0 z-10 pointer-events-none">
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full touch-none ${
          tool ? `pointer-events-auto ${tool === "text" ? "cursor-text" : "cursor-crosshair"}` : "pointer-events-none"
        }`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      />

      {draft && frame && (
        <input
          // A new box for every spot, so it starts empty and takes the focus.
          key={`${draft.left}:${draft.top}`}
          autoFocus
          dir="ltr"
          maxLength={MAX_TEXT_LENGTH}
          placeholder={t("draw_text_hint")}
          aria-label={t("draw_text")}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitText(e.currentTarget.value);
            else if (e.key === "Escape") setDraft(null);
          }}
          onBlur={(e) => commitText(e.currentTarget.value)}
          className="absolute min-w-40 max-w-[60%] bg-black/40 p-0 font-semibold leading-none outline outline-1 outline-dashed outline-white/70 placeholder:text-white/50 pointer-events-auto"
          style={{
            left: draft.left,
            top: draft.top,
            color,
            // Same size and font the finished text is painted in.
            fontSize: TEXT_SIZE * frame.rect.h,
            fontFamily: "system-ui, sans-serif",
          }}
        />
      )}

      {/* Top right in every language: the corner camera owns the top left. */}
      <div className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-black/60 p-1 pointer-events-auto" dir="ltr">
        {(tool === "pen" || tool === "text") && (
          <div className="flex items-center gap-1 px-1" role="group" aria-label={t("draw_color")}>
            {PEN_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => setColor(c)}
                aria-label={`${t("draw_color")} ${c}`}
                aria-pressed={color === c}
                className={`h-5 w-5 rounded-full border ${color === c ? "border-white ring-2 ring-white/70" : "border-white/40"}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        )}
        <button
          onClick={() => pickTool("pen")}
          aria-label={t("draw_pen")}
          title={t("draw_pen")}
          aria-pressed={tool === "pen"}
          className={toolButton(tool === "pen")}
        >
          <Pencil className="h-4 w-4" />
        </button>
        <button
          onClick={() => pickTool("text")}
          aria-label={t("draw_text")}
          title={t("draw_text")}
          aria-pressed={tool === "text"}
          className={toolButton(tool === "text")}
        >
          <Type className="h-4 w-4" />
        </button>
        <button
          onClick={() => pickTool("eraser")}
          aria-label={t("draw_eraser")}
          title={t("draw_eraser")}
          aria-pressed={tool === "eraser"}
          className={toolButton(tool === "eraser")}
        >
          <Eraser className="h-4 w-4" />
        </button>
        <button onClick={clearAll} aria-label={t("draw_clear")} title={t("draw_clear")} className={toolButton(false)}>
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
