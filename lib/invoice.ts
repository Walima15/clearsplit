import { encodePacked, isAddress, keccak256, toBytes, type Hex } from "viem";
import { BASE_SEPOLIA_CHAIN_ID, BPS_DENOMINATOR, MAX_RECIPIENTS } from "./chains";
import { bpsSum } from "./split";

export type InvoiceRecipient = {
  address: `0x${string}`;
  bps: number;
  label?: string;
};

export type InvoicePayload = {
  v: 1;
  invoiceId: Hex;
  amountUnits: string;
  recipients: InvoiceRecipient[];
  expiresAt: number;
  memo: string;
  memoHash: Hex;
  mode: "invoice" | "direct";
  chainId: number;
  createdAt: number;
};

export function memoHash(memo: string): Hex {
  return keccak256(toBytes(memo || "clearsplit"));
}

export function newInvoiceId(seed?: string): Hex {
  const random = seed ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return keccak256(encodePacked(["string"], [`clearsplit:${random}`]));
}

export function encodeInvoice(payload: InvoicePayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function decodeInvoice(data: string): InvoicePayload | null {
  try {
    const padded = data.replace(/-/g, "+").replace(/_/g, "/");
    const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
    const binary = atob(padded + pad);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as InvoicePayload;
    if (parsed?.v !== 1 || !Array.isArray(parsed.recipients)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function validateInvoiceDraft(input: {
  amountUnits: bigint;
  recipients: InvoiceRecipient[];
  expiresAt: number;
}): string | null {
  if (input.amountUnits <= 0n) return "Enter an amount greater than zero.";
  if (input.recipients.length === 0) return "Add at least one recipient.";
  if (input.recipients.length > MAX_RECIPIENTS) return `Cap recipients at ${MAX_RECIPIENTS}.`;
  for (const recipient of input.recipients) {
    if (!isAddress(recipient.address, { strict: false })) return "Every recipient must be a valid Base address.";
    if (!Number.isInteger(recipient.bps) || recipient.bps < 0) return "Each split must be a whole number of basis points.";
  }
  if (bpsSum(input.recipients) !== BPS_DENOMINATOR) return "Splits must total 100% (10,000 bps).";
  if (input.expiresAt !== 0 && input.expiresAt <= Math.floor(Date.now() / 1000)) {
    return "Expiry must be in the future.";
  }
  return null;
}

export function payPath(payload: InvoicePayload): string {
  return `/pay?data=${encodeInvoice(payload)}`;
}

export function defaultPayload(): InvoicePayload {
  const memo = "Lusaka studio retainer";
  return {
    v: 1,
    invoiceId: newInvoiceId("demo-template"),
    amountUnits: "12500000",
    recipients: [
      { address: "0xD34c1cE32B1Fa733222b77b8C73a84470d0517FF", bps: 7000, label: "Merchant" },
      { address: "0x1111111111111111111111111111111111111111", bps: 3000, label: "Studio partner" },
    ],
    expiresAt: 0,
    memo,
    memoHash: memoHash(memo),
    mode: "invoice",
    chainId: BASE_SEPOLIA_CHAIN_ID,
    createdAt: Math.floor(Date.now() / 1000),
  };
}
