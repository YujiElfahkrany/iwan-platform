// Reads today's usage of every limit in lib/limits/rules.ts. I/O only: each
// reader fetches one number; the meaning lives in the rules.
import mongoose from "mongoose";
import { SessionPresence } from "@/models/SessionPresence";
import { usageToday } from "@/lib/usageCounter";
import { bucketBytes, isR2Configured } from "@/lib/r2";
import { presenceSeconds, type Stretch } from "@/lib/presenceRules";
import {
  LIMIT_KEYS,
  MESSAGES_PER_PERSON_SECOND,
  agoraMonthRange,
  agoraUsageMinutes,
  peakConcurrent,
  periodKey,
  type LimitKey,
  type LimitReading,
} from "@/lib/limits/rules";

const AGORA_API = "https://api.agora.io";

function agoraAuth(): string | null {
  const id = process.env.AGORA_CUSTOMER_ID;
  const secret = process.env.AGORA_CUSTOMER_SECRET;
  return id && secret ? `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}` : null;
}

async function agoraGet(path: string, auth: string): Promise<unknown> {
  const res = await fetch(`${AGORA_API}${path}`, { headers: { Authorization: auth }, cache: "no-store" });
  if (!res.ok) throw new Error(`Agora ${path.split("?")[0]} answered ${res.status}`);
  return res.json();
}

/** Agora's usage API wants the project id, which differs from the app id the calls use. */
let agoraProjectId: string | null = null;

async function findAgoraProjectId(auth: string, appId: string): Promise<string> {
  if (agoraProjectId) return agoraProjectId;
  const body = (await agoraGet("/dev/v1/projects", auth)) as { projects?: { id: string; vendor_key: string }[] };
  const project = body.projects?.find((p) => p.vendor_key === appId);
  if (!project) throw new Error("no Agora project has this app id");
  agoraProjectId = project.id;
  return project.id;
}

/** Call minutes this month, as Agora bills them. Null when Agora's API keys are not set. */
async function readAgoraMinutes(now: Date): Promise<number | null> {
  const auth = agoraAuth();
  const appId = process.env.NEXT_PUBLIC_AGORA_APP_ID;
  if (!auth || !appId) return null;
  const projectId = await findAgoraProjectId(auth, appId);
  const { from, to } = agoraMonthRange(now);
  const query = new URLSearchParams({ project_id: projectId, from_date: from, to_date: to, business: "default" });
  return agoraUsageMinutes(await agoraGet(`/dev/v3/usage?${query}`, auth));
}

/** Everyone's time in calls this month, from the session log. */
async function monthStretches(now: Date): Promise<Stretch[]> {
  const month = periodKey("month", now);
  const rows = await SessionPresence.find(
    { dateKey: { $gte: `${month}-01`, $lte: `${month}-31` } },
    { intervals: 1 }
  ).lean<{ intervals: Stretch[] }[]>();
  return rows.flatMap((r) => r.intervals);
}

async function readDatabaseBytes(): Promise<number> {
  const db = mongoose.connection.db;
  if (!db) throw new Error("database is not connected");
  const stats = await db.stats();
  // Atlas's free cluster counts data plus indexes against its storage cap.
  return stats.dataSize + stats.indexSize;
}

/**
 * Turns one reader's outcome into a reading: a number, "not set up" for a
 * null, or the error, which is logged here and reported, never read as zero.
 */
async function reading(key: LimitKey, read: () => Promise<number | null>): Promise<LimitReading> {
  try {
    const used = await read();
    return used === null ? { key, status: "not_configured" } : { key, status: "ok", used };
  } catch (err) {
    console.error(`limits: reading ${key} failed:`, err);
    return { key, status: "error", error: err instanceof Error ? err.message : String(err) };
  }
}

/** Every limit's current usage, in LIMIT_KEYS order. Expects a connected database. */
export async function readLimits(now = new Date()): Promise<LimitReading[]> {
  // Read once for both messaging limits. Each of them awaits it and reports
  // its failure; this handler only keeps Node from flagging the rejection as
  // unhandled before they get to it.
  const stretches = monthStretches(now);
  stretches.catch(() => {});
  const readers: Record<LimitKey, () => Promise<number | null>> = {
    agora_minutes: () => readAgoraMinutes(now),
    signaling_messages: async () => presenceSeconds(await stretches) * MESSAGES_PER_PERSON_SECOND,
    signaling_peak: async () => peakConcurrent(await stretches),
    gemini_requests: () => usageToday("gemini", now),
    gmail_sends: () => usageToday("gmail", now),
    database_storage: readDatabaseBytes,
    recording_storage: async () => (isR2Configured() ? bucketBytes() : null),
  };
  return Promise.all(LIMIT_KEYS.map((key) => reading(key, readers[key])));
}
