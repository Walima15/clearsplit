"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAppState } from "@/components/AppState";
import { builderCode } from "@/lib/attribution";
import { basescanTx, networkName } from "@/lib/chains";
import { formatUsdc, shortAddress } from "@/lib/format";
import { ledgerToCsv, loadLedger, mergeLedger, type LedgerEntry, type LedgerStatus } from "@/lib/ledger";

type Filter = "all" | "paid" | "unpaid";

export function MerchantDashboard() {
  const { chainId } = useAppState();
  const [local, setLocal] = useState<LedgerEntry[]>([]);
  const [onchain, setOnchain] = useState<LedgerEntry[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLocal(loadLedger());
    fetch(`/api/ledger?chainId=${chainId}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((payload: { entries?: LedgerEntry[]; error?: string }) => {
        setOnchain(payload.entries ?? []);
        setError(payload.error ?? null);
      })
      .catch(() => setError("Unable to load onchain ledger events."));
  }, [chainId]);

  const entries = useMemo(() => mergeLedger(local, onchain), [local, onchain]);
  const visible = entries.filter((entry) => (filter === "all" ? true : entry.status === filter));

  const settled = entries.filter((entry) => entry.status === "paid" && !entry.preview);
  const totalSettled = settled.reduce((sum, entry) => sum + BigInt(entry.amountUnits), 0n);
  const active = entries.filter((entry) => entry.status === "unpaid").length;
  const uniqueRecipients = new Set(entries.flatMap((entry) => entry.recipients.map((recipient) => recipient.address.toLowerCase()))).size;
  const attributed = entries.filter((entry) => entry.attributed && entry.txHash && !entry.preview).length;

  function exportCsv() {
    const blob = new Blob([ledgerToCsv(visible)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `clearsplit-ledger-${chainId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Merchant ledger</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Invoices, settlement, and export</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
          Local invoices from this browser merge with live {networkName(chainId)} events when a contract address is configured.
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-4">
        <Kpi label="Total settled USDC" value={formatUsdc(totalSettled)} />
        <Kpi label="Active invoices" value={String(active)} />
        <Kpi label="Unique recipients" value={String(uniqueRecipients)} />
        <Kpi label={`${builderCode()} attributed txs`} value={String(attributed)} />
      </div>

      <section className="card p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {(["all", "paid", "unpaid"] as Filter[]).map((item) => (
              <button
                key={item}
                className={`rounded-lg px-3 py-2 text-sm capitalize ${filter === item ? "bg-cobalt-soft text-cobalt" : "btn-secondary"}`}
                onClick={() => setFilter(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <button className="btn-primary px-3 py-2 text-sm" onClick={exportCsv}>
            Export CSV
          </button>
        </div>
        {error ? <p className="mt-3 text-sm text-muted">{error}</p> : null}
        {visible.length === 0 ? (
          <p className="mt-6 text-sm text-muted">No invoices yet. Create a payment link to start the ledger.</p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-[0.12em] text-muted">
                <tr>
                  <th className="pb-2 font-medium">Invoice</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">USDC</th>
                  <th className="pb-2 font-medium">Recipients</th>
                  <th className="pb-2 font-medium">Transaction</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((entry) => (
                  <tr key={entry.id} className="border-t border-line">
                    <td className="py-3">
                      <p className="font-medium">{entry.memo || "Untitled invoice"}</p>
                      <p className="tabular text-xs text-muted">{shortAddress(entry.invoiceId, 6)}</p>
                      {entry.sharePath ? (
                        <Link className="text-xs text-cobalt hover:underline" href={entry.sharePath}>
                          Open checkout
                        </Link>
                      ) : null}
                    </td>
                    <td className="py-3 capitalize">{statusLabel(entry.status)}</td>
                    <td className="py-3 tabular">{formatUsdc(BigInt(entry.amountUnits))}</td>
                    <td className="py-3 tabular">{entry.recipients.length}</td>
                    <td className="py-3">
                      {entry.txHash && !entry.preview ? (
                        <a className="text-cobalt hover:underline" href={basescanTx(entry.txHash, entry.chainId)} target="_blank" rel="noreferrer">
                          Basescan
                        </a>
                      ) : entry.preview ? (
                        <span className="text-muted">Preview</span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function statusLabel(status: LedgerStatus): string {
  if (status === "paid") return "Paid";
  if (status === "cancelled") return "Cancelled";
  return "Unpaid";
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <section className="card p-5">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular">{value}</p>
    </section>
  );
}
