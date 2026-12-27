import { Attribution } from "ox/erc8021";
import type { Hex } from "viem";

export const DEFAULT_BUILDER_CODE = "bc_eubsnhu1";
export const PLACEHOLDER_BUILDER_CODE = "bc_placeholder";
export const ERC8021_MARKER = "80218021802180218021802180218021";

export function builderCode(): string {
  const value = process.env.NEXT_PUBLIC_BASE_BUILDER_CODE?.trim();
  return value && value.length > 0 ? value : DEFAULT_BUILDER_CODE;
}

export function isPlaceholderBuilderCode(code = builderCode()): boolean {
  return code === PLACEHOLDER_BUILDER_CODE || !/^bc_[a-z0-9_]{1,32}$/.test(code);
}

export function isRegisteredDashboardCode(code = builderCode()): boolean {
  return code === DEFAULT_BUILDER_CODE && !isPlaceholderBuilderCode(code);
}

/** Schema 0 ERC-8021 suffix: codes ASCII + codesLength + schemaId 0x00 + 16-byte 8021 marker. */
export function encodeSchema0Suffix(codes: string[]): Hex {
  const joined = codes.join(",");
  const bytes = new TextEncoder().encode(joined);
  if (bytes.length > 255) {
    throw new Error("Builder code payload exceeds ERC-8021 schema 0 length");
  }
  let hex = "0x";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  hex += bytes.length.toString(16).padStart(2, "0");
  hex += "00";
  hex += ERC8021_MARKER;
  return hex as Hex;
}

export function dataSuffix(): Hex {
  const codes = [builderCode()];
  try {
    return Attribution.toDataSuffix({ codes }) as Hex;
  } catch {
    return encodeSchema0Suffix(codes);
  }
}

export function suffixEndsWithMarker(suffix: string): boolean {
  return suffix.toLowerCase().endsWith(ERC8021_MARKER);
}

export function appendSuffix(data: Hex, suffix: Hex = dataSuffix()): Hex {
  const body = data.startsWith("0x") ? data.slice(2) : data;
  const tail = suffix.startsWith("0x") ? suffix.slice(2) : suffix;
  return `0x${body}${tail}` as Hex;
}

export function decodeSchema0Codes(suffix: string): string[] {
  const hex = suffix.toLowerCase().replace(/^0x/, "");
  if (!hex.endsWith(ERC8021_MARKER) || hex.length < 36) return [];
  const withoutMarker = hex.slice(0, -32);
  const schemaId = withoutMarker.slice(-2);
  if (schemaId !== "00") return [];
  const lengthHex = withoutMarker.slice(-4, -2);
  const length = Number.parseInt(lengthHex, 16);
  const codesHex = withoutMarker.slice(-4 - length * 2, -4);
  if (codesHex.length !== length * 2) return [];
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) {
    bytes[i] = Number.parseInt(codesHex.slice(i * 2, i * 2 + 2), 16);
  }
  return new TextDecoder().decode(bytes).split(",").filter(Boolean);
}
