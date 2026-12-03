import { NextRequest, NextResponse } from "next/server";
import { loadJpyRates } from "@/lib/fxFeed";

// What a visitor's browser needs to show prices in their own money: the
// country the host located them in (absent locally) and the rate table. Public,
// like the prices themselves; nothing here is about the visitor's account.
export async function GET(req: NextRequest) {
  try {
    const { rates } = await loadJpyRates();
    return NextResponse.json(
      { country: req.headers.get("x-vercel-ip-country"), rates },
      // Per visitor (the country differs), and good for an hour.
      { headers: { "Cache-Control": "private, max-age=3600" } }
    );
  } catch (err) {
    console.error("viewer-currency:", err);
    return NextResponse.json({ error: "Exchange rates are unavailable" }, { status: 502 });
  }
}
