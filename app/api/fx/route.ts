import { NextResponse } from "next/server";
import { FALLBACK_FX, type FxQuote } from "@/lib/fx";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const response = await fetch("https://open.er-api.com/v6/latest/USD", {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      return NextResponse.json(FALLBACK_FX);
    }
    const payload = (await response.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: { ZMW?: number };
    };
    const zmw = payload.rates?.ZMW;
    if (payload.result !== "success" || typeof zmw !== "number" || !Number.isFinite(zmw)) {
      return NextResponse.json(FALLBACK_FX);
    }
    const quote: FxQuote = {
      zmwPerUsd: zmw,
      source: "open.er-api.com",
      updatedAt: payload.time_last_update_utc ?? new Date().toISOString(),
      provider: "ExchangeRate-API open endpoint",
    };
    return NextResponse.json(quote);
  } catch {
    return NextResponse.json(FALLBACK_FX);
  }
}
