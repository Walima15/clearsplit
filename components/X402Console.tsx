"use client";

import { useMemo, useState } from "react";
import { encodeFunctionData } from "viem";
import { useAccount, useWriteContract } from "wagmi";
import { erc20Abi } from "@/lib/abi";
import { appendSuffix, dataSuffix } from "@/lib/attribution";
import {
  BASE_SEPOLIA_CHAIN_ID,
  BASE_SEPOLIA_USDC,
  X402_PRICE_UNITS,
  basescanTx,
  x402PayTo,
} from "@/lib/chains";

type ConsoleState = {
  status: number | null;
  headers: Record<string, string>;
  body: unknown;
};

export function X402Console() {
  const { isConnected, chainId } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const [unpaid, setUnpaid] = useState<ConsoleState | null>(null);
  const [paid, setPaid] = useState<ConsoleState | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const origin = typeof window === "undefined" ? "http://127.0.0.1:3000" : window.location.origin;
  const endpoint = `${origin}/api/x402/fx-insight`;

  const curlUnpaid = useMemo(() => `curl -i ${endpoint}`, [endpoint]);
  const curlSandbox = useMemo(
    () => `curl -i -H 'X-ClearSplit-Demo: sandbox' ${endpoint}`,
    [endpoint],
  );
  const curlPaid = useMemo(
    () => `curl -i -H 'X-PAYMENT-TX: ${txHash ?? "0xYOUR_BASE_SEPOLIA_TX"}' ${endpoint}`,
    [endpoint, txHash],
  );
  const tsSnippet = useMemo(
    () => `const unpaid = await fetch("${endpoint}");
console.log(unpaid.status, await unpaid.json());

const paid = await fetch("${endpoint}", {
  headers: { "X-ClearSplit-Demo": "sandbox" },
});
console.log(paid.status, await paid.json());`,
    [endpoint],
  );

  async function readResponse(response: Response): Promise<ConsoleState> {
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key] = value;
    });
    const text = await response.text();
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { status: response.status, headers, body };
  }

  async function requestUnpaid() {
    setBusy("unpaid");
    setError(null);
    try {
      const response = await fetch("/api/x402/fx-insight", { cache: "no-store" });
      setUnpaid(await readResponse(response));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(null);
    }
  }

  async function requestSandbox() {
    setBusy("sandbox");
    setError(null);
    try {
      const response = await fetch("/api/x402/fx-insight", {
        cache: "no-store",
        headers: { "X-ClearSplit-Demo": "sandbox" },
      });
      setPaid(await readResponse(response));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sandbox retry failed");
    } finally {
      setBusy(null);
    }
  }

  async function payAndRetry() {
    setBusy("pay");
    setError(null);
    try {
      if (!isConnected) {
        await requestSandbox();
        return;
      }
      if (chainId !== BASE_SEPOLIA_CHAIN_ID) {
        throw new Error("Switch the wallet to Base Sepolia before paying the x402 invoice.");
      }
      const suffix = dataSuffix();
      const hash = await writeContractAsync({
        address: BASE_SEPOLIA_USDC,
        abi: erc20Abi,
        functionName: "transfer",
        args: [x402PayTo(), X402_PRICE_UNITS],
        dataSuffix: suffix,
        chainId: BASE_SEPOLIA_CHAIN_ID,
      });
      setTxHash(hash);
      await waitForBaseSepoliaReceipt(hash);
      const response = await fetch("/api/x402/fx-insight", {
        cache: "no-store",
        headers: { "X-PAYMENT-TX": hash },
      });
      setPaid(await readResponse(response));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setBusy(null);
    }
  }

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(null), 1200);
  }

  const previewCalldata = appendSuffix(
    encodeFunctionData({
      abi: erc20Abi,
      functionName: "transfer",
      args: [x402PayTo(), X402_PRICE_UNITS],
    }),
    dataSuffix(),
  );

  return (
    <div className="min-w-0 space-y-6">
      <section className="card p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Live x402 Paywall & Agent Commerce Studio</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Pay $0.05 USDC. Unlock FX insight.</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
          `/api/x402/fx-insight` returns HTTP 402 with Base Sepolia USDC requirements until a verified transfer
          or the explicit sandbox header is presented. The paid response includes a live ZMW/USD quote and
          Base Sepolia fee telemetry.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button className="btn-secondary px-4 py-2.5 text-sm" disabled={Boolean(busy)} onClick={requestUnpaid}>
            {busy === "unpaid" ? "Requesting…" : "Call unpaid endpoint"}
          </button>
          <button className="btn-primary px-4 py-2.5 text-sm" disabled={Boolean(busy)} onClick={payAndRetry}>
            {busy === "pay"
              ? "Settling…"
              : isConnected
                ? "Pay $0.05 USDC on Base Sepolia (with Builder Code)"
                : "Pay $0.05 USDC in sandbox"}
          </button>
          <button className="btn-secondary px-4 py-2.5 text-sm" disabled={Boolean(busy)} onClick={requestSandbox}>
            {busy === "sandbox" ? "Retrying…" : "Retry with sandbox header"}
          </button>
        </div>
        {error ? <p className="mt-4 text-sm text-danger">{error}</p> : null}
        {txHash ? (
          <p className="mt-4 text-sm">
            Payment tx{" "}
            <a className="text-cobalt hover:underline" href={basescanTx(txHash)} target="_blank" rel="noreferrer">
              {txHash}
            </a>
          </p>
        ) : null}
        <p className="mt-4 break-all text-xs tabular text-muted">Attributed transfer calldata: {previewCalldata}</p>
      </section>

      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <ResponseCard title="402 Payment Required" state={unpaid} empty="Call the unpaid endpoint to inspect the raw 402." />
        <ResponseCard title="200 verified response" state={paid} empty="Pay or retry with the sandbox header to unlock the insight." />
      </div>

      <section className="card p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Copyable agent snippets</h2>
        <Snippet label="curl unpaid" value={curlUnpaid} copied={copied} onCopy={copy} />
        <Snippet label="curl sandbox" value={curlSandbox} copied={copied} onCopy={copy} />
        <Snippet label="curl paid tx" value={curlPaid} copied={copied} onCopy={copy} />
        <Snippet label="TypeScript agent" value={tsSnippet} copied={copied} onCopy={copy} />
      </section>
    </div>
  );
}

async function waitForBaseSepoliaReceipt(hash: string) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const response = await fetch("https://sepolia.base.org", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_getTransactionReceipt",
        params: [hash],
      }),
    });
    const payload = (await response.json()) as { result?: { status?: string } | null };
    if (payload.result) return payload.result;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error("Timed out waiting for the Base Sepolia payment receipt.");
}

function ResponseCard({ title, state, empty }: { title: string; state: ConsoleState | null; empty: string }) {
  return (
    <section className="card min-w-0 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {state?.status ? <span className="tabular text-sm text-muted">HTTP {state.status}</span> : null}
      </div>
      {state ? (
        <pre className="mt-4 max-h-[420px] max-w-full overflow-auto rounded-xl bg-canvas p-3 text-xs leading-5 tabular">
          {JSON.stringify({ headers: state.headers, body: state.body }, null, 2)}
        </pre>
      ) : (
        <p className="mt-4 text-sm text-muted">{empty}</p>
      )}
    </section>
  );
}

function Snippet({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: string | null;
  onCopy: (label: string, value: string) => void;
}) {
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">{label}</p>
        <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => onCopy(label, value)}>
          {copied === label ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="mt-2 max-w-full overflow-auto rounded-xl bg-canvas p-3 text-xs leading-5 tabular">{value}</pre>
    </div>
  );
}
