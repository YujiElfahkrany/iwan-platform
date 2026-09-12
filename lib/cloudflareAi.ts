// Server-only boundary to Cloudflare Workers AI. Like lib/gemini.ts and lib/r2.ts
// this file is pure I/O: the prompt is built in lib/classArt.ts and the pipeline
// lives in lib/classImage.ts. Not unit-testable without a real account.

/**
 * FLUX.1 [schnell], the text-to-image model on Workers AI. It is covered by the
 * free daily allowance (10,000 neurons), and one 1024px image at 4 steps costs
 * well under a thousandth of a dollar beyond it.
 */
const MODEL = "@cf/black-forest-labs/flux-1-schnell";

/** The model allows at most 8; 4 is its own default and already looks clean. */
const STEPS = 4;

export function isCloudflareAiConfigured(): boolean {
  return Boolean(process.env.CLOUDFLARE_AI_TOKEN && process.env.R2_ACCOUNT_ID);
}

/**
 * Generate one picture. Returns the raw JPEG bytes so the caller can crop them
 * and stamp the logo on. Throws on any transport or quota problem: an empty
 * buffer stored as a class picture would be a broken image on every card.
 */
export async function generateImage(prompt: string): Promise<Buffer> {
  const token = process.env.CLOUDFLARE_AI_TOKEN;
  // The Workers AI account is the same one that owns the R2 bucket.
  const accountId = process.env.R2_ACCOUNT_ID;
  if (!token || !accountId) {
    throw new Error("Cloudflare AI is not configured: set CLOUDFLARE_AI_TOKEN and R2_ACCOUNT_ID");
  }

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prompt, steps: STEPS }),
    }
  );

  if (!res.ok) {
    const body = (await res.text()).slice(0, 500);
    throw new Error(`Workers AI run failed: ${res.status} ${body}`);
  }

  const data = (await res.json()) as { result?: { image?: string }; errors?: unknown[] };
  const base64 = data.result?.image;
  if (typeof base64 !== "string" || !base64) {
    throw new Error(`Workers AI returned no image: ${JSON.stringify(data.errors ?? data).slice(0, 300)}`);
  }
  return Buffer.from(base64, "base64");
}
