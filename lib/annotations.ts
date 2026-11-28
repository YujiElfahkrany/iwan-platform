// Pen, text and eraser on a shared screen.
//
// Nothing is drawn into the video. Each stroke travels as a small message over
// the room channel and every viewer paints it on top of the shared picture.
// This module is the pure part: the message format, the list of strokes, and
// the geometry that puts a stroke on the same spot of the picture on every
// screen size and in the recording.
//
// Positions are stored relative to the shared picture itself, not the tile it
// is shown in: x and y run from 0 (left / top edge of the picture) to 1 (right
// / bottom edge). Line width and text size are fractions of the picture's height.

/** A rectangle inside a tile, in pixels. Same shape the recorder uses for the
 *  area a letterboxed video actually covers. */
export interface FrameRect {
  dx: number;
  dy: number;
  w: number;
  h: number;
}

export type Point = [x: number, y: number];

/** A pen line. */
export interface Stroke {
  kind: "stroke";
  id: string;
  color: string;
  /** Line width as a fraction of the picture's height. */
  width: number;
  points: Point[];
}

/** A line of typed text. */
export interface TextNote {
  kind: "text";
  id: string;
  color: string;
  /** Letter height as a fraction of the picture's height. */
  size: number;
  /** Top-left corner of the text. */
  at: Point;
  text: string;
}

/** Anything drawn on a shared screen. */
export type Mark = Stroke | TextNote;

/** Marks per shared screen, keyed by the id of the user who is sharing. */
export type AnnotationState = Record<string, Mark[]>;

export const PEN_COLORS = ["#e11d48", "#f59e0b", "#16a34a", "#2563eb", "#111827", "#ffffff"] as const;
/** Pen line width: about 4 px on a 720-line picture. */
export const PEN_WIDTH = 0.006;
/** Text size: about 25 px on a 720-line picture. */
export const TEXT_SIZE = 0.035;
export const MAX_TEXT_LENGTH = 200;
/** A letter is taken to be this wide, as a share of its height, when the
 *  eraser decides whether it touches a text. Exact widths depend on the font
 *  and are only known to a browser; the eraser does not need them. */
const LETTER_WIDTH_RATIO = 0.6;
/** How close the eraser must come to a stroke, as a fraction of the picture's height. */
export const ERASER_RADIUS = 0.02;

/** Limits that keep one misbehaving client from filling everybody's memory. */
export const MAX_POINTS_PER_MESSAGE = 200;
export const MAX_POINTS_PER_STROKE = 5000;
export const MAX_STROKES_PER_SCREEN = 1000;
const MAX_ID_LENGTH = 64;
const MAX_ERASE_IDS = 500;
const MAX_WIDTH = 0.1;
const MAX_TEXT_SIZE = 0.2;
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

/** Places a line of text. */
export interface DrawTextMessage extends DrawBase {
  op: "text";
  /** Unique per sender; receivers pair it with the sender's id. */
  id: string;
  color: string;
  size: number;
  at: Point;
  text: string;
}

/** Removes whole marks, by the ids the receivers know them under. */
export interface DrawEraseMessage extends DrawBase {
  op: "erase";
  ids: string[];
}

/** Removes every stroke on the screen. */
export interface DrawClearMessage extends DrawBase {
  op: "clear";
}

export type DrawMessage = DrawPointsMessage | DrawTextMessage | DrawEraseMessage | DrawClearMessage;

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

  if (msg.op === "text") {
    if (!isId(msg.id)) return null;
    if (typeof msg.color !== "string" || !COLOR_PATTERN.test(msg.color)) return null;
    if (typeof msg.size !== "number" || !(msg.size > 0 && msg.size <= MAX_TEXT_SIZE)) return null;
    if (!isPoint(msg.at)) return null;
    if (typeof msg.text !== "string" || msg.text.length === 0 || msg.text.length > MAX_TEXT_LENGTH) return null;
    return { ...base, op: "text", id: msg.id, color: msg.color, size: msg.size, at: msg.at, text: msg.text };
  }

  return null;
}

/** The id a mark is known under by everyone: two people may both call a
 *  stroke "1", and nobody may extend a stroke somebody else started. */
export function strokeKey(senderId: string, strokeId: string): string {
  return `${senderId}:${strokeId}`;
}

/** The marks after a drawing message from the given sender. Never changes
 *  the state passed in. */
export function applyDraw(state: AnnotationState, senderId: string, msg: DrawMessage): AnnotationState {
  const marks = state[msg.screen] ?? [];
  // Oldest marks go first once the screen is full.
  const withAdded = (mark: Mark): AnnotationState => ({
    ...state,
    [msg.screen]: [...marks, mark].slice(-MAX_STROKES_PER_SCREEN),
  });

  if (msg.op === "clear") {
    return marks.length === 0 ? state : { ...state, [msg.screen]: [] };
  }

  if (msg.op === "erase") {
    const doomed = new Set(msg.ids);
    const kept = marks.filter((m) => !doomed.has(m.id));
    return kept.length === marks.length ? state : { ...state, [msg.screen]: kept };
  }

  const key = strokeKey(senderId, msg.id);
  const index = marks.findIndex((m) => m.id === key);

  if (msg.op === "text") {
    // A repeated message for a text already placed changes nothing.
    if (index !== -1) return state;
    return withAdded({ kind: "text", id: key, color: msg.color, size: msg.size, at: msg.at, text: msg.text });
  }

  if (index === -1) {
    return withAdded({ kind: "stroke", id: key, color: msg.color, width: msg.width, points: msg.points });
  }
  const existing = marks[index];
  // The id belongs to a text: points cannot extend it.
  if (existing.kind !== "stroke") return state;
  const points = [...existing.points, ...msg.points].slice(0, MAX_POINTS_PER_STROKE);
  const next = [...marks];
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
 * Ids of the marks the eraser touches at the given position.
 *
 * x and y are fractions of different lengths (width and height), so distances
 * are measured after stretching x by the picture's width / height. The radius,
 * a stroke's width and a text's size are then all fractions of the height.
 */
export function marksHitBy(
  marks: readonly Mark[],
  at: Point,
  radius: number,
  aspect: number,
): string[] {
  const scale = (p: Point): Point => [p[0] * aspect, p[1]];
  const eraser = scale(at);
  return marks
    .filter((mark) => {
      if (mark.kind === "text") {
        // The text's box, grown by the eraser's radius on every side.
        const [left, top] = scale(mark.at);
        const width = mark.text.length * mark.size * LETTER_WIDTH_RATIO;
        return (
          eraser[0] >= left - radius && eraser[0] <= left + width + radius &&
          eraser[1] >= top - radius && eraser[1] <= top + mark.size + radius
        );
      }
      const reach = radius + mark.width / 2;
      const pts = mark.points.map(scale);
      if (pts.length === 1) return distanceToSegment(eraser, pts[0], pts[0]) <= reach;
      for (let i = 1; i < pts.length; i++) {
        if (distanceToSegment(eraser, pts[i - 1], pts[i]) <= reach) return true;
      }
      return false;
    })
    .map((mark) => mark.id);
}

/** True for a colour dark enough that a light edge reads better around it. */
function isDarkColor(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  // Perceived brightness, 0..255: green counts most, blue least.
  return 0.299 * r + 0.587 * g + 0.114 * b < 80;
}

/** Paints marks over the area of a canvas that the shared picture covers.
 *  The room and the recorder both paint with this, so they always agree. */
export function drawMarks(ctx: CanvasRenderingContext2D, marks: readonly Mark[], rect: FrameRect): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Text always runs from its corner to the right, whatever the page's
  // language, so it sits on the same spot for every viewer.
  ctx.direction = "ltr";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const x = (p: Point) => rect.dx + p[0] * rect.w;
  const y = (p: Point) => rect.dy + p[1] * rect.h;
  for (const mark of marks) {
    if (mark.kind === "text") {
      const size = mark.size * rect.h;
      ctx.font = `600 ${size}px system-ui, sans-serif`;
      // A thin contrasting edge keeps the text readable on any background.
      ctx.lineWidth = size * 0.14;
      ctx.strokeStyle = isDarkColor(mark.color) ? "rgba(255, 255, 255, 0.85)" : "rgba(0, 0, 0, 0.6)";
      ctx.strokeText(mark.text, x(mark.at), y(mark.at));
      ctx.fillStyle = mark.color;
      ctx.fillText(mark.text, x(mark.at), y(mark.at));
      continue;
    }
    const width = mark.width * rect.h;
    if (mark.points.length === 1) {
      // A tap without movement: a dot.
      ctx.fillStyle = mark.color;
      ctx.beginPath();
      ctx.arc(x(mark.points[0]), y(mark.points[0]), width / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.strokeStyle = mark.color;
    ctx.lineWidth = width;
    ctx.beginPath();
    mark.points.forEach((p, i) => (i === 0 ? ctx.moveTo(x(p), y(p)) : ctx.lineTo(x(p), y(p))));
    ctx.stroke();
  }
  ctx.restore();
}
