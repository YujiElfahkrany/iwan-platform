import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { loadJpyRates } from "@/lib/fxFeed";

// Exchange rates to yen for the top-up converter.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    return NextResponse.json(await loadJpyRates());
  } catch (err) {
    console.error("fx:", err);
    return NextResponse.json({ error: "Exchange rates are unavailable" }, { status: 502 });
  }
}
