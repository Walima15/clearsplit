"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getAddress, isAddress, type Hex } from "viem";
import { useAccount, useWriteContract } from "wagmi";
import { useAppState } from "@/components/AppState";
import { SharePanel } from "@/components/SharePanel";
import { clearSplitAbi } from "@/lib/abi";
import { dataSuffix } from "@/lib/attribution";
import { BPS_DENOMINATOR, DEMO_MERCHANT, DEMO_PARTNER, MAX_RECIPIENTS, networkName } from "@/lib/chains";
import { FALLBACK_FX, fetchFxQuote, type FxQuote } from "@/lib/fx";
import { formatBps, formatUsdc, formatZmw, parseUsdc } from "@/lib/format";
import {
  memoHash,
  newInvoiceId,
  payPath,
  validateInvoiceDraft,
  type InvoicePayload,
  type InvoiceRecipient,
} from "@/lib/invoice";
import { recordCreatedInvoice } from "@/lib/ledger";
import { bpsSum, previewSplit } from "@/lib/split";
import {
  deleteTemplate,
  loadTemplates,
  newTemplateId,
  upsertTemplate,
  type SplitTemplate,
} from "@/lib/templates";

type Currency = "USDC" | "ZMW";

const emptyRecipient = (): InvoiceRecipient => ({
  address: "0x",
  bps: 0,
  label: "",
});

export function InvoiceCreator() {
  const router = useRouter();
  const { isConnected, chainId: walletChainId } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const { chainId, liveContract, previewMode } = useAppState();

  const [currency, setCurrency] = useState<Currency>("USDC");
  const [usdcAmount, setUsdcAmount] = useState("12.50");
  const [amountInput, setAmountInput] = useState("12.50");
  const [memo, setMemo] = useState("Lusaka studio retainer");
  const [expiryHours, setExpiryHours] = useState("0");
  const [mode, setMode] = useState<"invoice" | "direct">("invoice");
  const [recipients, setRecipients] = useState<InvoiceRecipient[]>([
    { address: DEMO_MERCHANT, bps: 7000, label: "Merchant" },
    { address: DEMO_PARTNER, bps: 3000, label: "Studio partner" },
  ]);
  const [fx, setFx] = useState<FxQuote>(FALLBACK_FX);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<InvoicePayload | null>(null);
  const [templates, setTemplates] = useState<SplitTemplate[]>([]);
  const [templateName, setTemplateName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    fetchFxQuote().then(setFx).catch(() => setFx(FALLBACK_FX));
    setTemplates(loadTemplates());
  }, []);

  const amountUsdc = useMemo(() => {
    const numeric = Number(usdcAmount.replace(/,/g, ""));
    if (!Number.isFinite(numeric) || numeric <= 0) return 0;
    return numeric;
  }, [usdcAmount]);

  const amountUnits = useMemo(() => parseUsdc(amountUsdc.toFixed(6)), [amountUsdc]);
  const zmwTotal = amountUsdc * fx.zmwPerUsd;
  const splitPreview = previewSplit(
    amountUnits,
    recipients
      .filter((recipient) => isAddress(recipient.address, { strict: false }))
      .map((recipient) => ({ address: getAddress(recipient.address), bps: recipient.bps })),
  );
  const totalBps = bpsSum(recipients);

  function applyTemplate(template: SplitTemplate) {
    setMemo(template.memo);
    setRecipients(template.recipients.map((recipient) => ({ ...recipient })));
    setEditingId(template.id);
    setTemplateName(template.name);
    setError(null);
  }

  function saveCurrentTemplate() {
    const name = templateName.trim();
    if (!name) {
      setError("Name the template before saving.");
      return;
    }
    const editing = templates.find((item) => item.id === editingId);
    const replaceExisting = Boolean(editing && editing.name === name);
    const next = upsertTemplate({
      id: replaceExisting && editingId ? editingId : newTemplateId(),
      name,
      memo,
      recipients: recipients.map((recipient) => ({ ...recipient })),
    });
    setTemplates(next);
    setEditingId(next.find((item) => item.name === name)?.id ?? null);
    setStatus(replaceExisting ? `Updated template “${name}”.` : `Saved template “${name}”.`);
    setError(null);
  }

  function removeTemplate(id: string) {
    setTemplates(deleteTemplate(id));
    if (editingId === id) {
      setEditingId(null);
      setTemplateName("");
    }
  }

  function updateRecipient(index: number, patch: Partial<InvoiceRecipient>) {
    setRecipients((current) => current.map((recipient, i) => (i === index ? { ...recipient, ...patch } : recipient)));
  }

  function evenSplit() {
    if (recipients.length === 0) return;
    const base = Math.floor(BPS_DENOMINATOR / recipients.length);
    const remainder = BPS_DENOMINATOR - base * recipients.length;
    setRecipients((current) =>
      current.map((recipient, index) => ({
        ...recipient,
        bps: index === 0 ? base + remainder : base,
      })),
    );
  }

  function buildPayload(): InvoicePayload | null {
    const normalized: InvoiceRecipient[] = [];
    for (const recipient of recipients) {
      if (!isAddress(recipient.address, { strict: false })) {
        setError("Every recipient must be a valid Base address.");
        return null;
      }
      normalized.push({
        address: getAddress(recipient.address),
        bps: recipient.bps,
        label: recipient.label,
      });
    }
    const hours = Number(expiryHours);
    const expiresAt = hours > 0 ? Math.floor(Date.now() / 1000) + Math.round(hours * 3600) : 0;
    const problem = validateInvoiceDraft({ amountUnits, recipients: normalized, expiresAt });
    if (problem) {
      setError(problem);
      return null;
    }
    setError(null);
    return {
      v: 1,
      invoiceId: newInvoiceId(),
      amountUnits: amountUnits.toString(),
      recipients: normalized,
      expiresAt,
      memo,
      memoHash: memoHash(memo),
      mode,
      chainId,
      createdAt: Math.floor(Date.now() / 1000),
    };
  }

  async function createShareLink(registerOnchain: boolean) {
    const payload = buildPayload();
    if (!payload) return;

    if (registerOnchain) {
      if (previewMode) {
        setError("Turn off Preview / Test Mode to register the invoice onchain.");
        return;
      }
      if (!liveContract) {
        setError("Set the ClearSplit contract address for this network to register invoices onchain. The share link still works.");
        return;
      }
      if (!isConnected) {
        setError(`Connect a wallet to register the invoice on ${networkName(chainId)}.`);
        return;
      }
      if (walletChainId !== chainId) {
        setError(`Switch the wallet to ${networkName(chainId)} before registering the invoice.`);
        return;
      }
      try {
        setStatus(`Registering invoice on ${networkName(chainId)}…`);
        const hash = await writeContractAsync({
          address: liveContract,
          abi: clearSplitAbi,
          functionName: "createInvoice",
          args: [
            payload.invoiceId,
            BigInt(payload.amountUnits),
            payload.recipients.map((recipient) => recipient.address),
            payload.recipients.map((recipient) => recipient.bps),
            BigInt(payload.expiresAt),
            payload.memoHash as Hex,
          ],
          dataSuffix: dataSuffix(),
          chainId,
        });
        setStatus(`Invoice registered: ${hash}`);
      } catch (err) {
        setStatus(null);
        setError(err instanceof Error ? err.message : "Invoice registration failed.");
        return;
      }
    }

    const path = payPath(payload);
    const absolute = `${window.location.origin}${path}`;
    recordCreatedInvoice(payload, path);
    setShareUrl(absolute);
    setSharePayload(payload);
    setStatus(registerOnchain ? "Onchain invoice registered and share link ready." : "Shareable payment link ready.");
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.75fr)]">
        <section className="card min-w-0 p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Invoice & Split-Pay</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight">Collect USDC. Split it in one Base transaction.</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
                Quote in USDC or Zambian Kwacha, assign recipient basis points, and send a payment link.
                Settlement stays non-custodial on {networkName(chainId)}.
              </p>
            </div>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="text-muted">Amount</span>
              <div className="mt-2 flex gap-2">
                <input
                  className="w-full min-w-0 px-3 py-2.5 tabular"
                  value={amountInput}
                  onChange={(event) => {
                    const next = event.target.value;
                    setAmountInput(next);
                    const numeric = Number(next.replace(/,/g, ""));
                    if (!Number.isFinite(numeric) || numeric <= 0) {
                      setUsdcAmount("0");
                      return;
                    }
                    setUsdcAmount(currency === "USDC" ? next : (numeric / fx.zmwPerUsd).toFixed(6));
                  }}
                  inputMode="decimal"
                />
                <select
                  className="px-3 py-2.5"
                  value={currency}
                  onChange={(event) => {
                    const next = event.target.value as Currency;
                    const canonical = Number(usdcAmount);
                    if (Number.isFinite(canonical) && canonical > 0) {
                      setAmountInput(next === "ZMW" ? (canonical * fx.zmwPerUsd).toFixed(2) : canonical.toFixed(2));
                    }
                    setCurrency(next);
                  }}
                >
                  <option value="USDC">USDC</option>
                  <option value="ZMW">ZMW</option>
                </select>
              </div>
            </label>
            <label className="block text-sm">
              <span className="text-muted">Settlement path</span>
              <select className="mt-2 w-full px-3 py-2.5" value={mode} onChange={(event) => setMode(event.target.value as "invoice" | "direct")}>
                <option value="invoice">Invoice then payInvoice</option>
                <option value="direct">Direct split-pay</option>
              </select>
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-muted">Memo</span>
              <input className="mt-2 w-full px-3 py-2.5" value={memo} onChange={(event) => setMemo(event.target.value)} />
            </label>
            <label className="block text-sm">
              <span className="text-muted">Expiry in hours (0 = none)</span>
              <input
                className="mt-2 w-full px-3 py-2.5 tabular"
                value={expiryHours}
                onChange={(event) => setExpiryHours(event.target.value)}
                inputMode="numeric"
              />
            </label>
          </div>

          <div className="mt-8 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Recipients</h2>
            <div className="flex gap-2">
              <button className="btn-secondary px-3 py-2 text-sm" onClick={evenSplit}>
                Even split
              </button>
              <button
                className="btn-secondary px-3 py-2 text-sm"
                disabled={recipients.length >= MAX_RECIPIENTS}
                onClick={() => setRecipients((current) => [...current, emptyRecipient()])}
              >
                Add recipient
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {recipients.map((recipient, index) => (
              <div key={index} className="grid min-w-0 gap-2 rounded-xl border border-line p-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,0.8fr)_6.5rem_auto]">
                <input
                  className="min-w-0 px-3 py-2 text-sm tabular"
                  placeholder="0x recipient"
                  value={recipient.address}
                  onChange={(event) => updateRecipient(index, { address: event.target.value as `0x${string}` })}
                />
                <input
                  className="min-w-0 px-3 py-2 text-sm"
                  placeholder="Label"
                  value={recipient.label ?? ""}
                  onChange={(event) => updateRecipient(index, { label: event.target.value })}
                />
                <input
                  className="min-w-0 px-3 py-2 text-sm tabular"
                  value={recipient.bps}
                  onChange={(event) => updateRecipient(index, { bps: Number(event.target.value) || 0 })}
                  inputMode="numeric"
                  aria-label="Basis points"
                />
                <button
                  className="btn-secondary px-3 py-2 text-sm"
                  onClick={() => setRecipients((current) => current.filter((_, i) => i !== index))}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <p className={`mt-3 text-sm ${totalBps === BPS_DENOMINATOR ? "text-success" : "text-danger"}`}>
            Split total: <span className="tabular">{totalBps}</span> / 10,000 bps ({formatBps(totalBps)})
          </p>

          {error ? <p className="mt-4 text-sm text-danger">{error}</p> : null}
          {status ? <p className="mt-4 text-sm text-muted">{status}</p> : null}

          <div className="mt-6 flex flex-wrap gap-3">
            <button className="btn-primary px-4 py-2.5 text-sm" onClick={() => createShareLink(false)}>
              Generate payment link
            </button>
            <button className="btn-secondary px-4 py-2.5 text-sm" onClick={() => createShareLink(true)}>
              Register onchain + link
            </button>
            {shareUrl ? (
              <button className="btn-secondary px-4 py-2.5 text-sm" onClick={() => router.push(shareUrl.replace(window.location.origin, ""))}>
                Open checkout
              </button>
            ) : null}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="card p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Live quote</p>
            <p className="mt-3 text-3xl font-semibold tabular">{formatUsdc(amountUnits, 2)} USDC</p>
            <p className="mt-1 text-lg tabular text-muted">ZMW {formatZmw(zmwTotal)}</p>
            <p className="mt-3 text-xs leading-5 text-muted">
              1 USD = {fx.zmwPerUsd.toFixed(4)} ZMW · {fx.source} · {fx.updatedAt}
            </p>
          </section>
          <section className="card p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Settlement preview</p>
            <ul className="mt-3 space-y-3">
              {splitPreview.map((share) => (
                <li key={share.address} className="flex items-center justify-between gap-3 text-sm">
                  <span className="tabular">{share.address.slice(0, 8)}…</span>
                  <span className="tabular">{formatUsdc(share.amount)} USDC</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">Remainder dust is credited to the first recipient so 100% of the amount settles.</p>
          </section>
          <section className="card p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Team presets</p>
            <div className="mt-3 space-y-2">
              {templates.map((template) => (
                <div key={template.id} className="rounded-xl border border-line p-3">
                  <p className="text-sm font-medium">{template.name}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button className="btn-secondary px-2 py-1 text-xs" onClick={() => applyTemplate(template)}>
                      Load
                    </button>
                    <button
                      className="btn-secondary px-2 py-1 text-xs"
                      onClick={() => {
                        applyTemplate(template);
                        setStatus(`Editing “${template.name}”. Save to replace it.`);
                      }}
                    >
                      Edit
                    </button>
                    <button className="btn-secondary px-2 py-1 text-xs" onClick={() => removeTemplate(template.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <label className="mt-4 block text-sm">
              <span className="text-muted">Save current split</span>
              <input
                className="mt-2 w-full px-3 py-2 text-sm"
                placeholder="Template name"
                value={templateName}
                onChange={(event) => setTemplateName(event.target.value)}
              />
            </label>
            <button className="btn-primary mt-3 px-3 py-2 text-sm" onClick={saveCurrentTemplate}>
              Save template
            </button>
          </section>
        </aside>
      </div>
      {shareUrl && sharePayload ? <SharePanel url={shareUrl} payload={sharePayload} /> : null}
    </div>
  );
}
