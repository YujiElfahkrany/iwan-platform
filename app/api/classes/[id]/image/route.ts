import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Class } from "@/models/Class";
import { getObjectBytes } from "@/lib/r2";
import type { ClassForImage } from "@/lib/classImage";
import {
  CARD_CONTENT_TYPE,
  MAX_UPLOAD_BYTES,
  isClassImageConfigured,
  regenerateClassImage,
  uploadClassImage,
} from "@/lib/classImage";

/**
 * The class card picture, served to anyone.
 *
 * It has to be public and unauthenticated: WhatsApp, Telegram and every other
 * link preview fetches it as an anonymous visitor. Only the picture is exposed
 * here, never any class field.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await connectDB();
    const { id } = await params;
    const cls = await Class.findById(id, { imageKey: 1, imageTallKey: 1 }).lean<
      { imageKey?: string; imageTallKey?: string } | null
    >();
    // ?shape=tall is the portrait cut the home carousel fills its cards with;
    // anything else gets the wide one link previews expect.
    const wantsTall = req.nextUrl.searchParams.get("shape") === "tall";
    const key = wantsTall ? cls?.imageTallKey ?? cls?.imageKey : cls?.imageKey;
    if (!key) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const bytes = await getObjectBytes(key);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": CARD_CONTENT_TYPE,
        // Safe to cache hard: a regenerated picture is stored under a new key and
        // linked with a new ?v=, so this URL's bytes never change.
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/** The class named in the URL, if the caller is the teacher who owns it. */
async function ownedClass(
  _req: NextRequest,
  params: Promise<{ id: string }>
): Promise<{ value: ClassForImage } | { error: NextResponse }> {
  const session = await auth();
  if (!session?.user || session.user.role !== "teacher") {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  await connectDB();
  const { id } = await params;
  const cls = await Class.findById(id);
  if (!cls) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  if (cls.teacherId.toString() !== session.user.id) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  return {
    value: {
      id: cls._id.toString(),
      title: cls.title,
      subject: cls.subject,
      description: cls.description,
      imageKey: cls.imageKey,
      imageTallKey: cls.imageTallKey,
    },
  };
}

/** Regenerate the picture. The owning teacher only, and they wait for the result. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!isClassImageConfigured()) {
      return NextResponse.json({ error: "Image generation is not configured" }, { status: 503 });
    }
    const cls = await ownedClass(req, params);
    if ("error" in cls) return cls.error;

    const { generatedAt } = await regenerateClassImage(cls.value);
    return NextResponse.json({ imageUpdatedAt: generatedAt.toISOString() });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Replace the picture with one the teacher made themselves. The file is sent as
 * multipart form data under "file"; it is re-encoded into the same two shapes as
 * a generated picture, so nothing downstream has to know where it came from.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const cls = await ownedClass(req, params);
    if ("error" in cls) return cls.error;

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "File is too large" }, { status: 413 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    let generatedAt: Date;
    try {
      ({ generatedAt } = await uploadClassImage(cls.value, bytes));
    } catch (err) {
      // A file sharp cannot read is the uploader's problem, not a server fault.
      console.error("Rejected class image upload:", err);
      return NextResponse.json({ error: "Unsupported image" }, { status: 415 });
    }
    return NextResponse.json({ imageUpdatedAt: generatedAt.toISOString() });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
