"use client";

import { useEffect, useMemo, useState } from "react";
import { encodeFunctionData, type Hex } from "viem";
import {
  useAccount,
  useReadContract,
  useSendCalls,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { clearSplitAbi, erc20Abi } from "@/lib/abi";
import { appendSuffix, dataSuffix } from "@/lib/attribution";
import {
  BASE_SEPOLIA_CHAIN_ID,
  BASE_SEPOLIA_USDC,
  basescanTx,
  contractAddress,
} from "@/lib/chains";
import { FALLBACK_FX, fetchFxQuote, type FxQuote } from "@/lib/fx";
import { formatTimestamp, formatUsdc, formatZmw, shortAddress } from "@/lib/format";
import { decodeInvoice, defaultPayload, type InvoicePayload } from "@/lib/invoice";
import { previewSplit } from "@/lib/split";

type ReceiptState = {
  mode: "sandbox" | "onchain";
  hash: string;
  calldata: string;
  paidAt: string;
};

export function PayCheckout({ data, invoiceId }: { data?: string; invoiceId?: string }) {
  const { address, isConnected, chainId } = useAccount();
  const liveContract = contractAddress();
  const { writeContractAsync } = useWriteContract();
  const { sendCallsAsync } = useSendCalls();

  const [payload, setPayload] = useState<InvoicePayload | null>(null);
  const [fx, setFx] = useState<FxQuote>(FALLBACK_FX);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingHash, setPendingHash] = useState<Hex | undefined>();
  const [receipt, setReceipt] = useState<ReceiptState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const sandbox = !isConnected || !liveContract;

  useEffect(() => {
    fetchFxQuote().then(setFx).catch(() => setFx(FALLBACK_FX));
  }, []);

  useEffect(() => {
    if (data) {
      const decoded = decodeInvoice(data);
      if (!decoded) {
        setLoadError("This payment link is invalid or incomplete.");
        setPayload(null);
        return;
      }
      setPayload(decoded);
      setLoadError(null);
      return;
    }
    if (!invoiceId) {
      setPayload(defaultPayload());
      setLoadError(null);
    }
  }, [data, invoiceId]);

  const onchainId = (invoiceId && /^0x[a-fA-F0-9]{64}$/.test(invoiceId) ? invoiceId : payload?.invoiceId) as Hex | undefined;

  const invoiceQuery = useReadContract({
    address: liveContract ?? undefined,
    abi: clearSplitAbi,
    functionName: "getInvoice",
    args: onchainId ? [onchainId] : undefined,
    query: { enabled: Boolean(liveContract && onchainId && invoiceId) },
  });

  useEffect(() => {
    if (!invoiceId || !invoiceQuery.data) return;
    const [creator, , expiresAt, status, amount, memo, recipients, bps] = invoiceQuery.data;
    if (status === 0 || creator === "0x0000000000000000000000000000000000000000") {
      setLoadError("No onchain invoice exists for this id. Open a share link from the creator instead.");
      return;
    }
    setPayload({
      v: 1,
      invoiceId: invoiceId as Hex,
      amountUnits: amount.toString(),
      recipients: recipients.map((recipient, index) => ({
        address: recipient,
        bps: Number(bps[index]),
      })),
      expiresAt: Number(expiresAt),
      memo: memo,
      memoHash: memo,
      mode: "invoice",
      chainId: BASE_SEPOLIA_CHAIN_ID,
      createdAt: 0,
    });
    setLoadError(null);
  }, [invoiceId, invoiceQuery.data]);

  const balanceQuery = useReadContract({
    address: BASE_SEPOLIA_USDC,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address) },
  });

  const allowanceQuery = useReadContract({
    address: BASE_SEPOLIA_USDC,
    abi: erc20Abi,
    functionName: "allowance",
    args: address && liveContract ? [address, liveContract] : undefined,
    query: { enabled: Boolean(address && liveContract) },
  });

  const confirmation = useWaitForTransactionReceipt({ hash: pendingHash });

  useEffect(() => {
    if (confirmation.data && pendingHash && payload) {
      const calldata = buildCalldata(payload, liveContract);
      setReceipt({
        mode: "onchain",
        hash: pendingHash,
        calldata,
        paidAt: new Date().toISOString(),
      });
      setBusy(false);
    }
  }, [confirmation.data, pendingHash, payload, liveContract]);

  const amountUnits = payload ? BigInt(payload.amountUnits) : 0n;
  const shares = useMemo(
    () => (payload ? previewSplit(amountUnits, payload.recipients) : []),
    [payload, amountUnits],
  );
  const zmwTotal = (Number(amountUnits) / 1_000_000) * fx.zmwPerUsd;
  const balance = balanceQuery.data ?? 0n;
  const insufficient = Boolean(isConnected && balanceQuery.data !== undefined && balance < amountUnits);

  function buildCalldata(invoice: InvoicePayload, contract: `0x${string}` | null): string {
    const suffix = dataSuffix();
    if (contract && invoiceId && invoice.mode === "invoice") {
      const encoded = encodeFunctionData({
        abi: clearSplitAbi,
        functionName: "payInvoice",
        args: [invoice.invoiceId],
      });
      return appendSuffix(encoded, suffix);
    }
    const encoded = encodeFunctionData({
      abi: clearSplitAbi,
      functionName: "directSplitPay",
      args: [
        invoice.recipients.map((recipient) => recipient.address),
        invoice.recipients.map((recipient) => recipient.bps),
        BigInt(invoice.amountUnits),
        invoice.memoHash,
      ],
    });
    return appendSuffix(encoded, suffix);
  }

  async function paySandbox() {
    if (!payload) return;
    setBusy(true);
    setError(null);
    await new Promise((resolve) => setTimeout(resolve, 700));
    const fakeHash = `0x${payload.invoiceId.slice(2, 10)}${"ab".repeat(28)}`;
    setReceipt({
      mode: "sandbox",
      hash: fakeHash,
      calldata: buildCalldata(payload, liveContract),
      paidAt: new Date().toISOString(),
    });
    setBusy(false);
  }

  async function payOnchain() {
    if (!payload || !liveContract || !address) return;
    if (chainId !== BASE_SEPOLIA_CHAIN_ID) {
      setError("Switch the wallet to Base Sepolia before paying.");
      return;
    }
    if (payload.expiresAt && payload.expiresAt < Math.floor(Date.now() / 1000)) {
      setError("This invoice has expired.");
      return;
    }
    setBusy(true);
    setError(null);
    const suffix = dataSuffix();
    const amount = BigInt(payload.amountUnits);
    const needsApproval = (allowanceQuery.data ?? 0n) < amount;

    try {
      const approveData = encodeFunctionData({
        abi: erc20Abi,
        functionName: "approve",
        args: [liveContract, amount],
      });
      const settleWithInvoice = Boolean(invoiceId) && payload.mode === "invoice";
      const payData = settleWithInvoice
        ? encodeFunctionData({
            abi: clearSplitAbi,
            functionName: "payInvoice",
            args: [payload.invoiceId],
          })
        : encodeFunctionData({
            abi: clearSplitAbi,
            functionName: "directSplitPay",
            args: [
              payload.recipients.map((recipient) => recipient.address),
              payload.recipients.map((recipient) => recipient.bps),
              amount,
              payload.memoHash,
            ],
          });

      try {
        const calls = [];
        if (needsApproval) {
          calls.push({ to: BASE_SEPOLIA_USDC, data: appendSuffix(approveData, suffix) });
        }
        calls.push({ to: liveContract, data: appendSuffix(payData, suffix) });
        const result = await sendCallsAsync({
          calls,
          chainId: BASE_SEPOLIA_CHAIN_ID,
          capabilities: {
            dataSuffix: {
              value: suffix,
              optional: true,
            },
          },
        });
        const callsId = typeof result === "string" ? result : result.id;
        if (callsId && /^0x[a-fA-F0-9]{64}$/.test(callsId)) {
          setPendingHash(callsId as Hex);
        } else {
          setReceipt({
            mode: "onchain",
            hash: callsId ?? "erc5792-batch",
            calldata: appendSuffix(payData, suffix),
            paidAt: new Date().toISOString(),
          });
          setBusy(false);
        }
        return;
      } catch {
        if (needsApproval) {
          const approveHash = await writeContractAsync({
            address: BASE_SEPOLIA_USDC,
            abi: erc20Abi,
            functionName: "approve",
            args: [liveContract, amount],
            dataSuffix: suffix,
            chainId: BASE_SEPOLIA_CHAIN_ID,
          });
          setPendingHash(approveHash);
        }
        const hash = await writeContractAsync({
          address: liveContract,
          abi: clearSplitAbi,
          functionName: settleWithInvoice ? "payInvoice" : "directSplitPay",
          args: settleWithInvoice
            ? [payload.invoiceId]
            : [
                payload.recipients.map((recipient) => recipient.address),
                payload.recipients.map((recipient) => recipient.bps),
                amount,
                payload.memoHash,
              ],
          dataSuffix: suffix,
          chainId: BASE_SEPOLIA_CHAIN_ID,
        });
        setPendingHash(hash);
      }
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Payment failed.");
    }
  }

  if (loadError) {
    return <section className="card p-6 text-sm text-danger">{loadError}</section>;
  }

  if (!payload) {
    return <section className="card p-6 text-sm text-muted">Loading invoice…</section>;
  }

  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Payer Checkout</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Review and settle this invoice</h1>
          </div>
          {sandbox ? (
            <span className="rounded-full bg-[#fff6e0] px-3 py-1 text-xs font-semibold text-warn">
              Interactive Demo / Sandbox Mode
            </span>
          ) : (
            <span className="rounded-full bg-cobalt-soft px-3 py-1 text-xs font-semibold text-cobalt">
              Base Sepolia live settlement
            </span>
          )}
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <div>
            <p className="text-xs text-muted">Amount due</p>
            <p className="mt-1 text-2xl font-semibold tabular">{formatUsdc(amountUnits)} USDC</p>
            <p className="text-sm tabular text-muted">ZMW {formatZmw(zmwTotal)}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Memo</p>
            <p className="mt-1 text-sm">{payload.memo || "—"}</p>
            <p className="mt-2 text-xs text-muted">Expires {formatTimestamp(payload.expiresAt)}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Network</p>
            <p className="mt-1 text-sm">Base Sepolia · 84532</p>
            <p className="mt-2 text-xs text-muted">
              {isConnected ? `USDC balance ${formatUsdc(balance)}` : "Connect a wallet for live USDC checks"}
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-3 md:hidden">
          {shares.map((share, index) => (
            <div key={share.address} className="rounded-xl border border-line p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">{payload.recipients[index]?.label || "Recipient"}</p>
                  <p className="mt-1 break-all tabular text-xs text-muted">{share.address}</p>
                </div>
                <div className="text-right">
                  <p className="tabular text-sm">{formatUsdc(share.amount)} USDC</p>
                  <p className="tabular text-xs text-muted">{(share.bps / 100).toFixed(2)}%</p>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6 hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-[0.12em] text-muted">
              <tr>
                <th className="pb-2 font-medium">Recipient</th>
                <th className="pb-2 font-medium">Split</th>
                <th className="pb-2 font-medium">USDC</th>
              </tr>
            </thead>
            <tbody>
              {shares.map((share, index) => (
                <tr key={share.address} className="border-t border-line">
                  <td className="py-3">
                    <span className="block">{payload.recipients[index]?.label || "Recipient"}</span>
                    <span className="tabular text-xs text-muted">{share.address}</span>
                  </td>
                  <td className="py-3 tabular">{(share.bps / 100).toFixed(2)}%</td>
                  <td className="py-3 tabular">{formatUsdc(share.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {insufficient ? <p className="mt-4 text-sm text-danger">USDC balance is below the invoice amount. Use a Base Sepolia faucet, then retry.</p> : null}
        {error ? <p className="mt-4 text-sm text-danger">{error}</p> : null}

        <div className="mt-6 flex flex-wrap gap-3 no-print">
          {sandbox ? (
            <button className="btn-primary px-4 py-2.5 text-sm" disabled={busy || Boolean(receipt)} onClick={paySandbox}>
              {receipt ? "Sandbox payment complete" : busy ? "Settling sandbox payment…" : "Pay in sandbox"}
            </button>
          ) : (
            <button className="btn-primary px-4 py-2.5 text-sm" disabled={busy || insufficient || Boolean(receipt)} onClick={payOnchain}>
              {receipt ? "Payment complete" : busy ? "Confirm in wallet…" : "Approve + Pay with Builder Code"}
            </button>
          )}
        </div>
        {sandbox ? (
          <p className="mt-3 text-xs leading-5 text-muted">
            Sandbox mode is on because no wallet is connected or NEXT_PUBLIC_CLEARSPLIT_CONTRACT is unset.
            Reviewers can still complete invoice → split-pay → receipt → ERC-8021 inspection.
          </p>
        ) : null}
      </section>

      {receipt ? (
        <section className="card p-5 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Receipt</p>
          <h2 className="mt-2 text-xl font-semibold">Payment {receipt.mode === "sandbox" ? "simulated" : "settled"}</h2>
          <dl className="mt-4 grid gap-3 text-sm md:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">Paid at</dt>
              <dd className="tabular">{receipt.paidAt}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Payer</dt>
              <dd className="tabular">{address ? shortAddress(address, 6) : "Sandbox reviewer"}</dd>
            </div>
            <div className="md:col-span-2">
              <dt className="text-xs text-muted">Transaction</dt>
              <dd className="break-all tabular text-xs">{receipt.hash}</dd>
              {receipt.mode === "onchain" ? (
                <a className="mt-1 inline-block text-cobalt hover:underline" href={basescanTx(receipt.hash)} target="_blank" rel="noreferrer">
                  View on Base Sepolia Basescan
                </a>
              ) : (
                <p className="mt-1 text-xs text-muted">Sandbox receipt — no Basescan transaction was broadcast.</p>
              )}
            </div>
          </dl>
          <div className="mt-5 flex gap-3 no-print">
            <button className="btn-secondary px-3 py-2 text-sm" onClick={() => window.print()}>
              Print receipt
            </button>
            <button
              className="btn-secondary px-3 py-2 text-sm"
              onClick={async () => {
                await navigator.clipboard.writeText(window.location.href);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 1500);
              }}
            >
              {copiedLink ? "Copied payment link" : "Copy payment link"}
            </button>
          </div>
          <div className="mt-6">
            <p className="text-xs text-muted">Attributed calldata with ERC-8021 suffix</p>
            <p className="mt-2 break-all tabular text-xs leading-6">{receipt.calldata}</p>
            <p className="mt-2 text-xs text-muted">Builder Code bc suffix is inspected in the panel below.</p>
          </div>
        </section>
      ) : null}
    </div>
  );
}
