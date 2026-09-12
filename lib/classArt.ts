// Everything the class-artwork feature decides, with no I/O of its own: the two
// prompts, the parsing of the model's answer, and the naming of the stored file.
// The calls to Gemini and Cloudflare live in lib/gemini.ts and lib/cloudflareAi.ts,
// the orchestration in lib/classImage.ts.

/** Fields of a class the artwork is derived from. */
export interface ClassArtInput {
  title: string;
  subject: string;
  description?: string;
}

/** What the text model is asked to produce: an English description of a picture. */
export interface ArtBrief {
  brief: string;
}

const MAX_BRIEF_CHARS = 600;
/** Cloudflare rejects a prompt longer than this. */
export const MAX_IMAGE_PROMPT_CHARS = 2048;

/**
 * Motifs used when the text model is unavailable. Keys are matched against the
 * subject as substrings, in both languages, because subjects are free text typed
 * by teachers rather than a fixed enum.
 */
const SUBJECT_MOTIFS: { match: string[]; motif: string }[] = [
  { match: ["قرآن", "quran"], motif: "a closed gilded book on a carved wooden stand, geometric tilework behind it" },
  { match: ["تجويد", "tajweed"], motif: "flowing golden ribbons of light over a brass lantern" },
  { match: ["فقه", "fiqh"], motif: "a shelf of closed leather-bound books beside a brass scale" },
  { match: ["عقيدة", "aqeedah"], motif: "a star-filled night sky over a mosque courtyard" },
  { match: ["سيرة", "seerah"], motif: "a desert caravan road under date palms at sunrise" },
  { match: ["حديث", "hadith"], motif: "a brass inkwell and reed pen on a patterned carpet" },
  { match: ["عرب", "arabic"], motif: "a calligrapher's reed pens and ink pots on a wooden desk" },
  { match: ["تفسير", "tafseer"], motif: "lantern light falling across a carved wooden screen" },
];

const DEFAULT_MOTIF = "a lantern-lit study corner with closed books and geometric tilework";

/** The motif for a subject, or the neutral one when nothing matches. */
export function motifForSubject(subject: string): string {
  const needle = subject.toLowerCase();
  return SUBJECT_MOTIFS.find((m) => m.match.some((term) => needle.includes(term)))?.motif ?? DEFAULT_MOTIF;
}

/** The question put to the text model. Answered as JSON, see parseArtBrief. */
export function buildArtBriefPrompt(input: ClassArtInput): string {
  return [
    "You write art direction for the cover picture of an online Islamic-studies class.",
    "",
    `Class title: ${input.title}`,
    `Subject: ${input.subject}`,
    input.description ? `Description: ${input.description}` : "",
    "",
    `Answer with JSON holding one field, "brief": one or two English sentences describing a`,
    "scene or pattern that suits this class. Describe objects, setting and mood only.",
    "Hard rules: no people, no faces, and nothing that could carry writing — no open books,",
    "no pages, no scrolls, no banners, no signs. Closed books, lanterns, arches, tilework,",
    "carved screens, plants and landscapes are good.",
    "Warm palette: brown, cream, gold, with teal as an accent. Avoid blue-dominated scenes.",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Validates the text model's answer. Throws rather than repairing a half-answer:
 * a silently emptied brief would produce a generic picture for every class and
 * nobody would notice the model had stopped working.
 */
export function parseArtBrief(raw: unknown): ArtBrief {
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!parsed || typeof parsed !== "object") throw new Error("Art brief is not an object");
  const { brief } = parsed as Record<string, unknown>;
  if (typeof brief !== "string" || !brief.trim()) throw new Error("Art brief has no brief");
  return { brief: brief.trim().slice(0, MAX_BRIEF_CHARS) };
}

/**
 * The prompt sent to the image model. The palette and the empty bottom-right
 * corner are fixed here so every card looks like it belongs to the same site and
 * the logo composited later has somewhere quiet to sit.
 *
 * Lettering is forbidden outright. Models of this size cannot spell in any
 * script, and the Arabic they invent reads as gibberish to the people this site
 * is for — the class title is drawn as real text on the card instead.
 */
export function buildImagePrompt(brief: ArtBrief): string {
  const prompt = [
    `Wide banner illustration: ${brief.brief}`,
    "Style: warm Islamic geometric art, hand-painted textures, deep brown and cream background, gold and teal accents, soft lantern light.",
    "Absolutely no text, no letters, no calligraphy, no numerals and no signs anywhere in the picture: decoration only.",
    "No open books and no visible pages — any book is closed.",
    "Leave the bottom-right corner plain and uncluttered.",
    "No people, no faces, no hands.",
  ].join(" ");
  return prompt.slice(0, MAX_IMAGE_PROMPT_CHARS);
}

/**
 * The two shapes each class picture is kept in: the wide one link previews
 * expect, and the tall one the home carousel fills its cards with. Both are cut
 * from the same generated artwork.
 */
export type ImageShape = "wide" | "tall";

/**
 * Where one rendering of a class picture is stored. Each rendering gets its own
 * key from its timestamp: overwriting a stable key would leave every cache — the
 * browser's, WhatsApp's, Telegram's — serving the picture it fetched first.
 */
export function buildClassImageKey(classId: string, generatedAt: Date, shape: ImageShape = "wide"): string {
  return `class-images/${classId}/${generatedAt.getTime()}-${shape}.jpg`;
}

/**
 * Public URL of a class picture, or null when the class has none. The version
 * query is what makes a regenerated picture reach clients that cached the old one.
 */
export function classImagePath(
  classId: string,
  imageUpdatedAt: Date | string | null | undefined,
  shape: ImageShape = "wide"
): string | null {
  if (!imageUpdatedAt) return null;
  const version = new Date(imageUpdatedAt).getTime();
  if (Number.isNaN(version)) return null;
  const tall = shape === "tall" ? "&shape=tall" : "";
  return `/api/classes/${classId}/image?v=${version}${tall}`;
}

/** Path of the public page a shared link points at. */
export function classSharePath(locale: string, classId: string): string {
  return `/${locale}/classes/${classId}`;
}
