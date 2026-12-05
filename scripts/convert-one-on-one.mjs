// One-off: turns every old one-to-one lesson into a one-session class
// (lib/oneOnOneConversion.ts). Run it BEFORE deploying the code that drops
// one-to-one, or those lessons stop showing on anyone's dashboard.
//
//   ENV_FILE=.env.production.local ./scripts/convert-one-on-one.sh
//
// Safe to re-run. Lessons it cannot convert are printed with the reason and
// left untouched.
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { createJiti } from "jiti";

const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  console.error("MONGODB_URI not set");
  process.exit(1);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(import.meta.url, { alias: { "@": root } });
const { convertOldLessons } = await jiti.import(path.join(root, "lib/oneOnOneConversion.ts"));

await mongoose.connect(MONGODB_URI);
try {
  const report = await convertOldLessons();
  console.log(`Converted ${report.converted.length} lesson(s).`);
  for (const s of report.skipped) console.log(`Skipped booking ${s.bookingId}: ${s.reason}`);
} finally {
  await mongoose.disconnect();
}
