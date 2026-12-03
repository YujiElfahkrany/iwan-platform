// Server-only boundary to the Gemini API. Everything here is I/O against
// Google, so it carries no decisions of its own — the prompt and the parsing of
// the answer live in lib/sessionNotes.ts, the batching in lib/sessionNotesSweep.ts.
// Keep it thin: this file is not unit-testable without a real API key.
import { PLATFORM_LOCALES } from "@/lib/captions";
import { countUsage } from "@/lib/usageCounter";

/**
 * Free tier for this model: 10 requests/minute, 250 requests/day.
 * If the daily cap is ever the binding limit, switch to the flash-lite variant
 * (same request shape, higher requests/day allowance).
 *
 * Google retires these names: gemini-2.5-flash started answering 404 with
 * "no longer available to new users" in September 2026, which silently stopped
 * both session notes and class artwork until the name here was updated.
 */
const MODEL = "gemini-3.6-flash";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

/** Forces the answer into the shape parseArtBrief expects. */
const ART_BRIEF_SCHEMA = {
  type: "object",
  properties: { brief: { type: "string" } },
  required: ["brief"],
};

/** Forces the answer into the trilingual note shape parseNotesResponse expects. */
const NOTES_SCHEMA = {
  type: "object",
  properties: Object.fromEntries(PLATFORM_LOCALES.map((locale) => [locale, { type: "string" }])),
  required: [...PLATFORM_LOCALES],
};

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

/**
 * Ask Gemini for one session's notes. Returns the model's raw text payload for
 * parseNotesResponse to validate. Throws on any transport, quota or shape
 * problem so the caller can count the attempt instead of storing junk notes.
 */
export async function generateSessionNotes(prompt: string): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini is not configured: set GEMINI_API_KEY");

  // Every request counts against the daily cap, answered or not.
  await countUsage("gemini");
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: NOTES_SCHEMA,
        temperature: 0.2,
      },
    }),
  });

  if (!res.ok) {
    const body = (await res.text()).slice(0, 500);
    throw new Error(`Gemini generateContent failed: ${res.status} ${body}`);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== "string") {
    // Happens on a safety block or an empty candidate list; surfacing it keeps
    // the retry counter honest rather than pretending we got notes.
    throw new Error("Gemini generateContent returned no text candidate");
  }
  return text;
}

/**
 * Ask Gemini to turn one class's details into art direction for its card
 * picture. Returns the raw text payload for parseArtBrief to validate. Throws on
 * any transport, quota or shape problem so the caller can fall back to the
 * subject motif instead of storing a picture built from junk.
 */
export async function generateArtBrief(prompt: string): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini is not configured: set GEMINI_API_KEY");

  // Every request counts against the daily cap, answered or not.
  await countUsage("gemini");
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: ART_BRIEF_SCHEMA,
        // Higher than the notes call on purpose: two classes on the same subject
        // should not end up with the same picture.
        temperature: 0.9,
      },
    }),
  });

  if (!res.ok) {
    const body = (await res.text()).slice(0, 500);
    throw new Error(`Gemini generateContent failed: ${res.status} ${body}`);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== "string") {
    throw new Error("Gemini generateContent returned no text candidate");
  }
  return text;
}
