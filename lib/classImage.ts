// Makes the picture that sits on a class card and in a shared link's preview.
// The decisions (prompts, file naming) are in lib/classArt.ts; the network calls
// in lib/gemini.ts, lib/cloudflareAi.ts and lib/r2.ts. What is left here is the
// order of the steps and the image compositing.
import path from "node:path";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { Class } from "@/models/Class";
import { connectDB } from "@/lib/mongodb";
import { generateArtBrief, isGeminiConfigured } from "@/lib/gemini";
import { generateImage, isCloudflareAiConfigured } from "@/lib/cloudflareAi";
import { deleteObject, isR2Configured, putObject } from "@/lib/r2";
import { MAX_UPLOAD_BYTES } from "@/lib/classImageLimits";
import {
  ArtBrief,
  ClassArtInput,
  ImageShape,
  buildArtBriefPrompt,
  buildClassImageKey,
  buildImagePrompt,
  motifForSubject,
  parseArtBrief,
} from "@/lib/classArt";

/**
 * The two cuts taken from one piece of generated art: the wide one link previews
 * expect (Open Graph's own size) and the tall one the home carousel fills its
 * portrait cards with.
 */
export const CARD_SIZES: Record<ImageShape, { width: number; height: number }> = {
  wide: { width: 1200, height: 630 },
  tall: { width: 900, height: 1200 },
};
export const CARD_CONTENT_TYPE = "image/jpeg";

/** How wide the logo sits on the finished card, and how far off the edges. */
const LOGO_WIDTH = 190;
const LOGO_MARGIN = 36;
/** Cream plate behind the logo, so it reads over dark or busy artwork. */
const LOGO_PADDING = 18;
const LOGO_PLATE_COLOR = "#f7f1e8";
const LOGO_PLATE_OPACITY = 0.92;
const LOGO_PLATE_RADIUS = 20;

const LOGO_PATH = path.join(process.cwd(), "public", "logo.png");

export function isClassImageConfigured(): boolean {
  return isCloudflareAiConfigured() && isR2Configured();
}

/**
 * Art direction for one class. Gemini writes it when it can; when it cannot —
 * no key configured, or its free daily quota is spent — the subject's own motif
 * is used instead, because a class still deserves a picture. The failure is
 * logged rather than swallowed so a key that stopped working is visible.
 */
export async function buildBrief(input: ClassArtInput): Promise<ArtBrief> {
  if (isGeminiConfigured()) {
    try {
      return parseArtBrief(await generateArtBrief(buildArtBriefPrompt(input)));
    } catch (err) {
      console.error("Art brief generation failed, falling back to the subject motif:", err);
    }
  }
  return { brief: motifForSubject(input.subject) };
}

/**
 * Crops the generated square to one card shape and stamps the real logo on it.
 * The logo is composited from the PNG rather than drawn by the image model,
 * which cannot reproduce a mark accurately — and it goes on after the crop, so
 * neither cut can slice through it.
 */
export async function renderCard(generated: Buffer, shape: ImageShape = "wide"): Promise<Buffer> {
  const { width, height } = CARD_SIZES[shape];
  const { data: logo, info } = await sharp(await readFile(LOGO_PATH))
    .resize({ width: LOGO_WIDTH })
    .png()
    .toBuffer({ resolveWithObject: true });

  const plateWidth = info.width + LOGO_PADDING * 2;
  const plateHeight = info.height + LOGO_PADDING * 2;
  const plate = Buffer.from(
    `<svg width="${plateWidth}" height="${plateHeight}">
       <rect width="${plateWidth}" height="${plateHeight}" rx="${LOGO_PLATE_RADIUS}"
             fill="${LOGO_PLATE_COLOR}" fill-opacity="${LOGO_PLATE_OPACITY}" />
     </svg>`
  );

  // Both are placed by coordinates rather than by gravity, which would glue them
  // to the very edge with no margin around them.
  const plateTop = height - plateHeight - LOGO_MARGIN;
  const plateLeft = width - plateWidth - LOGO_MARGIN;

  return sharp(generated, { limitInputPixels: MAX_UPLOAD_PIXELS })
    .resize(width, height, { fit: "cover", position: "attention" })
    .composite([
      { input: plate, top: plateTop, left: plateLeft },
      { input: logo, top: plateTop + LOGO_PADDING, left: plateLeft + LOGO_PADDING },
    ])
    .jpeg({ quality: 85 })
    .toBuffer();
}

/** A class as the picture pipeline needs it. */
export interface ClassForImage extends ClassArtInput {
  id: string;
  imageKey?: string;
  imageTallKey?: string;
}

/** What a teacher may upload. Anything else is refused before sharp sees it. */
export const ALLOWED_UPLOAD_FORMATS = ["jpeg", "png", "webp"];
/**
 * Pixel ceiling for an uploaded picture. A few megabytes of PNG can decode to
 * hundreds of megapixels, so the file-size check alone would not stop a file
 * crafted to exhaust memory while it is being decoded.
 */
const MAX_UPLOAD_PIXELS = 50_000_000;

export { MAX_UPLOAD_BYTES };

/**
 * Cut, stamp, store and record one picture for a class, replacing any earlier
 * one. Shared by the generated pictures and the ones teachers upload, so both
 * end up as the same two shapes under the same naming.
 *
 * Every rendering lands under its own key and the class document is pointed at
 * it, so caches never have to be told anything: the URL changes with the
 * picture. The previous object is removed only after the document is saved —
 * the other order would leave a class pointing at a deleted file if the save
 * failed.
 */
export async function storeClassImage(
  cls: ClassForImage,
  source: Buffer
): Promise<{ key: string; generatedAt: Date }> {
  const [wide, tall] = await Promise.all([renderCard(source, "wide"), renderCard(source, "tall")]);

  const generatedAt = new Date();
  const key = buildClassImageKey(cls.id, generatedAt, "wide");
  const tallKey = buildClassImageKey(cls.id, generatedAt, "tall");
  await Promise.all([
    putObject(key, wide, CARD_CONTENT_TYPE),
    putObject(tallKey, tall, CARD_CONTENT_TYPE),
  ]);

  await connectDB();
  await Class.updateOne(
    { _id: cls.id },
    { $set: { imageKey: key, imageTallKey: tallKey, imageUpdatedAt: generatedAt } }
  );

  // An orphaned object only costs storage, so a failed cleanup must not fail the
  // regeneration the teacher asked for.
  for (const replaced of [cls.imageKey, cls.imageTallKey]) {
    if (!replaced || replaced === key || replaced === tallKey) continue;
    await deleteObject(replaced).catch((err) =>
      console.error(`Failed to delete replaced class image ${replaced}:`, err)
    );
  }

  return { key, generatedAt };
}

/**
 * Draw a fresh picture for a class and store it.
 *
 * One generated picture, two cuts of it: a class never shows two different
 * scenes depending on where it is displayed.
 */
export async function regenerateClassImage(cls: ClassForImage): Promise<{ key: string; generatedAt: Date }> {
  if (!isClassImageConfigured()) {
    throw new Error("Class images need CLOUDFLARE_AI_TOKEN and the R2 bucket to be configured");
  }
  const brief = await buildBrief(cls);
  return storeClassImage(cls, await generateImage(buildImagePrompt(brief)));
}

/**
 * Store a picture a teacher uploaded, in place of the generated one. Throws on
 * anything sharp cannot read as one of the allowed formats, so a renamed file
 * is refused rather than stored as a broken card.
 */
export async function uploadClassImage(
  cls: ClassForImage,
  upload: Buffer
): Promise<{ key: string; generatedAt: Date }> {
  if (!isR2Configured()) throw new Error("Class images need the R2 bucket to be configured");
  const { format } = await sharp(upload, { limitInputPixels: MAX_UPLOAD_PIXELS }).metadata();
  if (!format || !ALLOWED_UPLOAD_FORMATS.includes(format)) {
    throw new Error(`Unsupported image format: ${format ?? "unknown"}`);
  }
  return storeClassImage(cls, upload);
}

/**
 * Give a class a picture if it has none. Used after a class is created, where
 * nobody is waiting on the result — a failure is logged and the card simply
 * keeps its plain header until a teacher presses Regenerate.
 */
export async function ensureClassImage(cls: ClassForImage): Promise<void> {
  if (cls.imageKey || !isClassImageConfigured()) return;
  try {
    await regenerateClassImage(cls);
  } catch (err) {
    console.error(`Failed to generate the picture for class ${cls.id}:`, err);
  }
}
