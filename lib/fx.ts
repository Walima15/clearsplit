export type FxQuote = {
  zmwPerUsd: number;
  source: "open.er-api.com" | "fallback";
  updatedAt: string;
  provider: string;
};

export const FALLBACK_FX: FxQuote = {
  zmwPerUsd: 22.67,
  source: "fallback",
  updatedAt: "2026-12-27T00:00:00.000Z",
  provider: "ClearSplit fallback rate",
};

export async function fetchFxQuote(): Promise<FxQuote> {
  const response = await fetch("/api/fx", { cache: "no-store" });
  if (!response.ok) return FALLBACK_FX;
  return (await response.json()) as FxQuote;
}
