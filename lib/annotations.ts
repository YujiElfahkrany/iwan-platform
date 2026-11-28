// Pen and eraser on a shared screen.
//
// Nothing is drawn into the video. Each stroke travels as a small message over
// the room channel and every viewer paints it on top of the shared picture.
// This module is the pure part: the message format, the list of strokes, and
// the geometry that puts a stroke on the same spot of the picture on every
// screen size and in the recording.
//
// Positions are stored relative to the shared picture itself, not the tile it
// is shown in: x and y run from 0 (left / top edge of the picture) to 1 (right
// / bottom edge). Line width is a fraction of the picture's height.

/** A rectangle inside a tile, in pixels. Same shape the recorder uses for the
 *  area a letterboxed video actually covers. */
export interface FrameRect {
  dx: number;
  dy: number;
  w: number;
  h: number;
}

export type Point = [x: number, y: number];

export interface Stroke {
  id: string;
  color: string;
  /** Line width as a fraction of the picture's height. */
  width: number;
  points: Point[];
}

/** Strokes per shared screen, keyed by the id of the user who is sharing. */
export type AnnotationState = Record<string, Stroke[]>;

export const PEN_COLORS = ["#e11d48", "#f59e0b", "#16a34a", "#2563eb", "#111827", "#ffffff"] as const;
/** Pen line width: about 4 px on a 720-line picture. */
export const PEN_WIDTH = 0.006;
/** How close the eraser must come to a stroke, as a fraction of the picture's height. */
export const ERASER_RADIUS = 0.02;

/** Limits that keep one misbehaving client from filling everybody's memory. */
export const MAX_POINTS_PER_MESSAGE = 200;
export const MAX_POINTS_PER_STROKE = 5000;
export const MAX_STROKES_PER_SCREEN = 1000;
const MAX_ID_LENGTH = 64;
const MAX_ERASE_IDS = 500;
const MAX_WIDTH = 0.1;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

interface DrawBase {
  v: 1;
  type: "draw";
  /** Id of the user whose shared screen is being drawn on. */
  screen: string;
}

/** Adds points to a stroke. The first message for an id starts the stroke. */
export interface DrawPointsMessage extends DrawBase {
  op: "points";
  /** Unique per sender; receivers pair it with the sender's id. */
  id: string;
  color: string;
  width: number;
  points: Point[];
}

/** Removes whole strokes, by the ids the receivers know them under. */
export interface DrawEraseMessage extends DrawBase {
  op: "erase";
  ids: string[];
}

/** Removes every stroke on the screen. */
export interface DrawClearMessage extends DrawBase {
  op: "clear";
}

export type DrawMessage = DrawPointsMessage | DrawEraseMessage | DrawClearMessage;

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_ID_LENGTH;
}

function isPoint(value: unknown): value is Point {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1)
  );
}

/** Checks an already-decoded room message. Returns null unless it is a
 *  well-formed drawing message within the limits above. */
export function parseDrawMessage(msg: Record<string, unknown>): DrawMessage | null {
  if (msg.v !== 1 || msg.type !== "draw" || !isId(msg.screen)) return null;
  const base = { v: 1, type: "draw", screen: msg.screen } as const;

  if (msg.op === "clear") return { ...base, op: "clear" };

  if (msg.op === "erase") {
    if (!Array.isArray(msg.ids) || msg.ids.length > MAX_ERASE_IDS || !msg.ids.every(isId)) return null;
    return { ...base, op: "erase", ids: msg.ids };
  }

  if (msg.op === "points") {
    if (!isId(msg.id)) return null;
    if (typeof msg.color !== "string" || !COLOR_PATTERN.test(msg.color)) return null;
    if (typeof msg.width !== "number" || !(msg.width > 0 && msg.width <= MAX_WIDTH)) return null;
    if (!Array.isArray(msg.points) || msg.points.length === 0) return null;
    if (msg.points.length > MAX_POINTS_PER_MESSAGE || !msg.points.every(isPoint)) return null;
    return { ...base, op: "points", id: msg.id, color: msg.color, width: msg.width, points: msg.points };
  }

  return null;
}

/** The id a stroke is known under by everyone: two people may both call a
 *  stroke "1", and nobody may extend a stroke somebody else started. */
export function strokeKey(senderId: string, strokeId: string): string {
  return `${senderId}:${strokeId}`;
}

/** The strokes after a drawing message from the given sender. Never changes
 *  the state passed in. */
export function applyDraw(state: AnnotationState, senderId: string, msg: DrawMessage): AnnotationState {
  const strokes = state[msg.screen] ?? [];

  if (msg.op === "clear") {
    return strokes.length === 0 ? state : { ...state, [msg.screen]: [] };
  }

  if (msg.op === "erase") {
    const doomed = new Set(msg.ids);
    const kept = strokes.filter((s) => !doomed.has(s.id));
    return kept.length === strokes.length ? state : { ...state, [msg.screen]: kept };
  }

  const key = strokeKey(senderId, msg.id);
  const index = strokes.findIndex((s) => s.id === key);
  if (index === -1) {
    const added = [...strokes, { id: key, color: msg.color, width: msg.width, points: msg.points }];
    // Oldest strokes go first once the screen is full.
    return { ...state, [msg.screen]: added.slice(-MAX_STROKES_PER_SCREEN) };
  }
  const existing = strokes[index];
  const points = [...existing.points, ...msg.points].slice(0, MAX_POINTS_PER_STROKE);
  const next = [...strokes];
  next[index] = { ...existing, points };
  return { ...state, [msg.screen]: next };
}

/** Forgets the drawings of every screen that is no longer being shared. */
export function keepScreens(state: AnnotationState, sharedBy: readonly string[]): AnnotationState {
  const live = new Set(sharedBy);
  const stale = Object.keys(state).filter((id) => !live.has(id));
  if (stale.length === 0) return state;
  const next: AnnotationState = {};
  for (const [id, strokes] of Object.entries(state)) if (live.has(id)) next[id] = strokes;
  return next;
}

/** A position in the tile (pixels) as a position on the picture (0..1).
 *  Presses in the bars around the picture land on its nearest edge. */
export function toFramePoint(px: number, py: number, rect: FrameRect): Point {
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  // Four decimals is a tenth of a pixel on a 1000-pixel picture, and keeps messages short.
  const round = (n: number) => Math.round(clamp(n) * 10000) / 10000;
  return [round((px - rect.dx) / rect.w), round((py - rect.dy) / rect.h)];
}

/** Distance from p to the segment a-b. */
function distanceToSegment(p: Point, a: Point, b: Point): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const lengthSq = abx * abx + aby * aby;
  // t is how far along a-b the closest point lies, held between the two ends.
  const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / lengthSq));
  return Math.hypot(p[0] - (a[0] + t * abx), p[1] - (a[1] + t * aby));
}

/**
 * Ids of the strokes the eraser touches at the given position.
 *
 * x and y are fractions of different lengths (width and height), so distances
 * are measured after stretching x by the picture's width / height. The radius
 * and the stroke's own width are then both fractions of the height.
 */
export function strokesHitBy(
  strokes: readonly Stroke[],
  at: Point,
  radius: number,
  aspect: number,
): string[] {
  const scale = (p: Point): Point => [p[0] * aspect, p[1]];
  const eraser = scale(at);
  return strokes
    .filter((stroke) => {
      const reach = radius + stroke.width / 2;
      const pts = stroke.points.map(scale);
      if (pts.length === 1) return distanceToSegment(eraser, pts[0], pts[0]) <= reach;
      for (let i = 1; i < pts.length; i++) {
        if (distanceToSegment(eraser, pts[i - 1], pts[i]) <= reach) return true;
      }
      return false;
    })
    .map((stroke) => stroke.id);
}

/** The few canvas calls painting needs, so the room and the recorder share one painter. */
type StrokeCanvas = Pick<
  CanvasRenderingContext2D,
  "beginPath" | "moveTo" | "lineTo" | "stroke" | "arc" | "fill" | "save" | "restore"
> & { lineWidth: number; lineCap: CanvasLineCap; lineJoin: CanvasLineJoin; strokeStyle: unknown; fillStyle: unknown };

/** Paints strokes over the area of a canvas that the shared picture covers. */
export function drawStrokes(ctx: StrokeCanvas, strokes: readonly Stroke[], rect: FrameRect): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const stroke of strokes) {
    const width = stroke.width * rect.h;
    const x = (p: Point) => rect.dx + p[0] * rect.w;
    const y = (p: Point) => rect.dy + p[1] * rect.h;
    if (stroke.points.length === 1) {
      // A tap without movement: a dot.
      ctx.fillStyle = stroke.color;
      ctx.beginPath();
      ctx.arc(x(stroke.points[0]), y(stroke.points[0]), width / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = width;
    ctx.beginPath();
    stroke.points.forEach((p, i) => (i === 0 ? ctx.moveTo(x(p), y(p)) : ctx.lineTo(x(p), y(p))));
    ctx.stroke();
  }
  ctx.restore();
}
