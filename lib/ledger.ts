import type { InvoicePayload, InvoiceRecipient } from "./invoice";

export type LedgerStatus = "unpaid" | "paid" | "cancelled";

export type LedgerEntry = {
  id: string;
  invoiceId: string;
  memo: string;
  amountUnits: string;
  recipients: InvoiceRecipient[];
  status: LedgerStatus;
  chainId: number;
  createdAt: number;
  paidAt?: string;
  txHash?: string;
  sharePath?: string;
  source: "local" | "onchain" | "merged";
  mode: "invoice" | "direct";
  attributed: boolean;
  preview?: boolean;
};

const STORAGE_KEY = "clearsplit.ledger.v1";

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadLedger(): LedgerEntry[] {
  if (!canUseStorage()) return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]") as LedgerEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLedger(entries: LedgerEntry[]): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

export function upsertLedgerEntry(entry: LedgerEntry): LedgerEntry[] {
  const current = loadLedger();
  const index = current.findIndex((item) => item.invoiceId.toLowerCase() === entry.invoiceId.toLowerCase());
  const next =
    index >= 0
      ? current.map((item, i) => (i === index ? { ...item, ...entry, source: item.source === "onchain" ? "merged" : entry.source } : item))
      : [entry, ...current];
  saveLedger(next);
  return next;
}

export function recordCreatedInvoice(payload: InvoicePayload, sharePath: string): LedgerEntry[] {
  return upsertLedgerEntry({
    id: payload.invoiceId,
    invoiceId: payload.invoiceId,
    memo: payload.memo,
    amountUnits: payload.amountUnits,
    recipients: payload.recipients,
    status: "unpaid",
    chainId: payload.chainId,
    createdAt: payload.createdAt,
    sharePath,
    source: "local",
    mode: payload.mode,
    attributed: true,
  });
}

export function recordSettledInvoice(input: {
  payload: InvoicePayload;
  txHash: string;
  paidAt: string;
  sharePath?: string;
  preview?: boolean;
}): LedgerEntry[] {
  return upsertLedgerEntry({
    id: input.payload.invoiceId,
    invoiceId: input.payload.invoiceId,
    memo: input.payload.memo,
    amountUnits: input.payload.amountUnits,
    recipients: input.payload.recipients,
    status: "paid",
    chainId: input.payload.chainId,
    createdAt: input.payload.createdAt,
    paidAt: input.paidAt,
    txHash: input.txHash,
    sharePath: input.sharePath,
    source: "local",
    mode: input.payload.mode,
    attributed: !input.preview,
    preview: Boolean(input.preview),
  });
}

export function mergeLedger(local: LedgerEntry[], onchain: LedgerEntry[]): LedgerEntry[] {
  const map = new Map<string, LedgerEntry>();
  for (const entry of local) map.set(entry.invoiceId.toLowerCase(), entry);
  for (const entry of onchain) {
    const key = entry.invoiceId.toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, entry);
      continue;
    }
    map.set(key, {
      ...existing,
      ...entry,
      memo: existing.memo || entry.memo,
      sharePath: existing.sharePath ?? entry.sharePath,
      recipients: entry.recipients.length > 0 ? entry.recipients : existing.recipients,
      status: entry.status === "paid" || existing.status === "paid" ? "paid" : entry.status,
      txHash: entry.txHash ?? existing.txHash,
      paidAt: entry.paidAt ?? existing.paidAt,
      source: "merged",
      attributed: existing.attributed || entry.attributed,
    });
  }
  return [...map.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export function ledgerToCsv(entries: LedgerEntry[]): string {
  const header = [
    "invoiceId",
    "status",
    "memo",
    "amountUsdc",
    "chainId",
    "recipients",
    "txHash",
    "createdAt",
    "paidAt",
    "source",
    "builderCodeAttributed",
  ];
  const rows = entries.map((entry) =>
    [
      entry.invoiceId,
      entry.status,
      csvEscape(entry.memo),
      (Number(entry.amountUnits) / 1_000_000).toFixed(6),
      String(entry.chainId),
      csvEscape(entry.recipients.map((recipient) => `${recipient.address}:${recipient.bps}`).join("|")),
      entry.txHash ?? "",
      new Date(entry.createdAt * 1000).toISOString(),
      entry.paidAt ?? "",
      entry.source,
      entry.attributed ? "yes" : "no",
    ].join(","),
  );
  return [header.join(","), ...rows].join("\n");
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
