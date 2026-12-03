#!/usr/bin/env node
// Lists the video rooms that have people in them right now, straight from
// Agora. Used before every push: a push deploys, and a deploy must never land
// during a live lesson.
//
// Exit codes: 0 = no room in use, 1 = a lesson is live, 2 = could not check.
// "Could not check" blocks a push too: not knowing is not the same as quiet.
//
// Needs in .env.local: NEXT_PUBLIC_AGORA_APP_ID, AGORA_CUSTOMER_ID,
// AGORA_CUSTOMER_SECRET (Agora Console → Developer Toolkit → RESTful API).
import fs from "node:fs";

const PAGE_SIZE = 500; // the largest page Agora allows

function readEnvFile(path) {
  if (!fs.existsSync(path)) return {};
  const env = {};
  for (const line of fs.readFileSync(path, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match) env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

async function liveRooms({ appId, customerId, customerSecret }) {
  const auth = Buffer.from(`${customerId}:${customerSecret}`).toString("base64");
  const rooms = [];
  for (let page = 0; ; page += 1) {
    const url = `https://api.agora.io/dev/v1/channel/${encodeURIComponent(appId)}?page_no=${page}&page_size=${PAGE_SIZE}`;
    const res = await fetch(url, { headers: { Authorization: `Basic ${auth}` } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.success !== true) {
      throw new Error(`Agora answered ${res.status}: ${body.message ?? JSON.stringify(body).slice(0, 200)}`);
    }
    const channels = body.data?.channels ?? [];
    rooms.push(...channels.filter((c) => c.user_count > 0));
    if ((page + 1) * PAGE_SIZE >= (body.data?.total_size ?? 0)) return rooms;
  }
}

const env = { ...readEnvFile(".env.local"), ...process.env };
const config = {
  appId: env.NEXT_PUBLIC_AGORA_APP_ID,
  customerId: env.AGORA_CUSTOMER_ID,
  customerSecret: env.AGORA_CUSTOMER_SECRET,
};
const ENV_NAMES = { appId: "NEXT_PUBLIC_AGORA_APP_ID", customerId: "AGORA_CUSTOMER_ID", customerSecret: "AGORA_CUSTOMER_SECRET" };
const missing = Object.entries(config).filter(([, v]) => !v).map(([k]) => ENV_NAMES[k]);
if (missing.length) {
  console.error(`live-lessons: cannot check, missing ${missing.join(", ")} in .env.local`);
  process.exit(2);
}

try {
  const rooms = await liveRooms(config);
  if (rooms.length === 0) {
    console.log("live-lessons: no room is in use right now.");
    process.exit(0);
  }
  console.log(`live-lessons: ${rooms.length} room(s) in use right now:`);
  for (const r of rooms) console.log(`  ${r.channel_name}  (${r.user_count} connected)`);
  process.exit(1);
} catch (err) {
  console.error(`live-lessons: cannot check — ${err.message}`);
  process.exit(2);
}
