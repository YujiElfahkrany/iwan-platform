import { NextResponse } from "next/server";
import { loadJpyRates } from "@/lib/fxFeed";

// The rate table a visitor's browser needs to show prices in dollars. Public,
// like the prices themselves; nothing here is about the visitor.
export async function GET() {
  try {
    const { rates } = await loadJpyRates();
    return NextResponse.json({ rates }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch (err) {
    console.error("viewer-currency:", err);
    return NextResponse.json({ error: "Exchange rates are unavailable" }, { status: 502 });
  }
}
