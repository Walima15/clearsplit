"use client";

import { useMemo, useState } from "react";
import { QrCode } from "@/components/QrCode";
import { formatUsdc } from "@/lib/format";
import type { InvoicePayload } from "@/lib/invoice";
import { networkName } from "@/lib/chains";

export function SharePanel({ url, payload }: { url: string; payload: InvoicePayload }) {
  const [copied, setCopied] = useState<string | null>(null);
  const summary = useMemo(() => {
    const lines = [
      `ClearSplit invoice`,
      `Amount: ${formatUsdc(BigInt(payload.amountUnits))} USDC`,
      `Memo: ${payload.memo || "—"}`,
      `Network: ${networkName(payload.chainId)}`,
      `Recipients:`,
      ...payload.recipients.map(
        (recipient) =>
          `- ${recipient.label || "Recipient"} ${recipient.address} ${(recipient.bps / 100).toFixed(2)}%`,
      ),
      url,
    ];
    return lines.join("\n");
  }, [payload, url]);

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(summary)}`;
  const twitter = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    `Pay this ClearSplit invoice: ${formatUsdc(BigInt(payload.amountUnits))} USDC on ${networkName(payload.chainId)}`,
  )}&url=${encodeURIComponent(url)}`;

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(null), 1400);
  }

  return (
    <section className="card p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Share invoice</p>
      <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start">
        <QrCode value={url} label="Scan to open checkout" />
        <div className="min-w-0 flex-1 space-y-3">
          <p className="break-all rounded-xl bg-canvas px-3 py-3 text-xs tabular">{url}</p>
          <div className="flex flex-wrap gap-2">
            <a className="btn-primary px-3 py-2 text-sm" href={whatsapp} target="_blank" rel="noreferrer">
              Share on WhatsApp
            </a>
            <a className="btn-secondary px-3 py-2 text-sm" href={twitter} target="_blank" rel="noreferrer">
              Share on X
            </a>
            <button className="btn-secondary px-3 py-2 text-sm" onClick={() => copy("link", url)}>
              {copied === "link" ? "Copied link" : "Copy link"}
            </button>
            <button className="btn-secondary px-3 py-2 text-sm" onClick={() => copy("summary", summary)}>
              {copied === "summary" ? "Copied summary" : "Copy invoice summary"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
