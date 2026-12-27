import { formatUnits, parseUnits } from "viem";
import { USDC_DECIMALS } from "./chains";

export function shortAddress(address: string, size = 4): string {
  if (!address) return "";
  return `${address.slice(0, 2 + size)}…${address.slice(-size)}`;
}

export function formatUsdc(units: bigint | string | number, digits = 2): string {
  const value = typeof units === "bigint" ? units : BigInt(units);
  const formatted = Number(formatUnits(value, USDC_DECIMALS));
  return formatted.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatUsdcFixed(units: bigint): string {
  return formatUnits(units, USDC_DECIMALS);
}

export function parseUsdc(amount: string): bigint {
  const cleaned = amount.replace(/,/g, "").trim();
  if (!cleaned || Number.isNaN(Number(cleaned))) return 0n;
  return parseUnits(cleaned, USDC_DECIMALS);
}

export function formatZmw(amount: number): string {
  return amount.toLocaleString("en-ZM", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatBps(bps: number): string {
  return `${(bps / 100).toFixed(2)}%`;
}

export function formatTimestamp(unixSeconds: number): string {
  if (!unixSeconds) return "No expiry";
  return new Date(unixSeconds * 1000).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
