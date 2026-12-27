"use client";

import { useMemo, useState } from "react";
import { encodeFunctionData } from "viem";
import { useAccount, useWriteContract } from "wagmi";
import { useAppState } from "@/components/AppState";
import { erc20Abi } from "@/lib/abi";
import { appendSuffix, dataSuffix } from "@/lib/attribution";
import { X402_PRICE_UNITS, basescanTx, networkName, usdcAddress, x402PayTo } from "@/lib/chains";

type ConsoleState = {
  status: number | null;
  headers: Record<string, string>;
  body: unknown;
};

type Endpoint = "fx-insight" | "split-verify";

export function X402Console() {
  const { isConnected, chainId: walletChainId } = useAccount();
  const { chainId, previewMode } = useAppState();
  const { writeContractAsync } = useWriteContract();
  const [endpoint, setEndpoint] = useState<Endpoint>("fx-insight");
  const [splitTx, setSplitTx] = useState("");
  const [unpaid, setUnpaid] = useState<ConsoleState | null>(null);
  const [paid, setPaid] = useState<ConsoleState | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const origin = typeof window === "undefined" ? "http://127.0.0.1:3000" : window.location.origin;
  const path = endpoint === "fx-insight" ? "/api/x402/fx-insight" : "/api/x402/split-verify";
  const url = `${origin}${path}${endpoint === "split-verify" && splitTx ? `?splitTx=${splitTx}` : ""}`;

  const curlUnpaid = useMemo(() => `curl -i ${url}`, [url]);
  const curlSandbox = useMemo(() => `curl -i -H 'X-ClearSplit-Demo: sandbox' ${url}`, [url]);
  const curlPaid = useMemo(
    () =>
      endpoint === "split-verify"
        ? `curl -i -H 'X-PAYMENT-TX: ${txHash ?? "0xYOUR_PAYMENT_TX"}' -H 'X-SPLIT-TX: ${splitTx || "0xYOUR_SPLIT_TX"}' ${origin}${path}`
        : `curl -i -H 'X-PAYMENT-TX: ${txHash ?? "0xYOUR_BASE_TX"}' ${url}`,
    [endpoint, origin, path, splitTx, txHash, url],
  );
  const tsSnippet = useMemo(
    () => `import { createWalletClient, custom, http } from "viem";
import { baseSepolia } from "viem/chains";

const unpaid = await fetch("${url}");
console.log(unpaid.status, await unpaid.json());

const paid = await fetch("${url}", {
  headers: { "X-ClearSplit-Demo": "sandbox" },
});
console.log(paid.status, await paid.json());

// Live retry after a USDC transfer that includes the ClearSplit dataSuffix:
// headers: { "X-PAYMENT-TX": hash${endpoint === "split-verify" ? ', "X-SPLIT-TX": splitTx' : ""} }`,
    [endpoint, url],
  );
  const pySnippet = useMemo(
    () => `import json, urllib.request

req = urllib.request.Request("${url}")
try:
    urllib.request.urlopen(req)
except urllib.error.HTTPError as err:
    print(err.code)
    print(err.headers.get("PAYMENT-REQUIRED"))
    print(err.read().decode())

paid = urllib.request.Request("${url}", headers={"X-ClearSplit-Demo": "sandbox"})
print(json.load(urllib.request.urlopen(paid)))`,
    [url],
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

  function requestPath() {
    if (endpoint === "split-verify" && splitTx) return `${path}?splitTx=${encodeURIComponent(splitTx)}`;
    return path;
  }

  async function requestUnpaid() {
    setBusy("unpaid");
    setError(null);
    try {
      const response = await fetch(requestPath(), { cache: "no-store" });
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
      const response = await fetch(requestPath(), {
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
      if (!isConnected || previewMode) {
        await requestSandbox();
        return;
      }
      if (walletChainId !== chainId) {
        throw new Error(`Switch the wallet to ${networkName(chainId)} before paying the x402 invoice.`);
      }
      const suffix = dataSuffix();
      const hash = await writeContractAsync({
        address: usdcAddress(chainId),
        abi: erc20Abi,
        functionName: "transfer",
        args: [x402PayTo(), X402_PRICE_UNITS],
        dataSuffix: suffix,
        chainId,
      });
      setTxHash(hash);
      await waitForReceipt(chainId, hash);
      const headers: Record<string, string> = { "X-PAYMENT-TX": hash };
      if (endpoint === "split-verify") headers["X-SPLIT-TX"] = splitTx;
      const response = await fetch(path, { cache: "no-store", headers });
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
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">x402 developer portal</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Machine-payable APIs for Base agents</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
          Both endpoints return HTTP 402 until a verified 0.05 USDC payment or the Preview / Test Mode header is presented.
          Payments and split-pay proofs are checked on Base Sepolia and Base Mainnet through public RPC.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            className={`rounded-lg px-3 py-2 text-sm ${endpoint === "fx-insight" ? "bg-cobalt-soft text-cobalt" : "btn-secondary"}`}
            onClick={() => {
              setEndpoint("fx-insight");
              setUnpaid(null);
              setPaid(null);
            }}
          >
            /api/x402/fx-insight
          </button>
          <button
            className={`rounded-lg px-3 py-2 text-sm ${endpoint === "split-verify" ? "bg-cobalt-soft text-cobalt" : "btn-secondary"}`}
            onClick={() => {
              setEndpoint("split-verify");
              setUnpaid(null);
              setPaid(null);
            }}
          >
            /api/x402/split-verify
          </button>
        </div>
        {endpoint === "split-verify" ? (
          <label className="mt-4 block text-sm">
            <span className="text-muted">Split-pay transaction hash</span>
            <input
              className="mt-2 w-full px-3 py-2.5 tabular"
              placeholder="0x…"
              value={splitTx}
              onChange={(event) => setSplitTx(event.target.value)}
            />
          </label>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-3">
          <button className="btn-secondary px-4 py-2.5 text-sm" disabled={Boolean(busy)} onClick={requestUnpaid}>
            {busy === "unpaid" ? "Requesting…" : "Call unpaid endpoint"}
          </button>
          <button className="btn-primary px-4 py-2.5 text-sm" disabled={Boolean(busy)} onClick={payAndRetry}>
            {busy === "pay"
              ? "Settling…"
              : isConnected && !previewMode
                ? `Pay $0.05 USDC on ${networkName(chainId)}`
                : "Unlock in Preview / Test Mode"}
          </button>
          <button className="btn-secondary px-4 py-2.5 text-sm" disabled={Boolean(busy)} onClick={requestSandbox}>
            {busy === "sandbox" ? "Retrying…" : "Retry with sandbox header"}
          </button>
        </div>
        {error ? <p className="mt-4 text-sm text-danger">{error}</p> : null}
        {txHash ? (
          <p className="mt-4 text-sm">
            Payment tx{" "}
            <a className="text-cobalt hover:underline" href={basescanTx(txHash, chainId)} target="_blank" rel="noreferrer">
              {txHash}
            </a>
          </p>
        ) : null}
        <p className="mt-4 break-all text-xs tabular text-muted">Attributed transfer calldata: {previewCalldata}</p>
      </section>

      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <ResponseCard title="402 Payment Required" state={unpaid} empty="Call the unpaid endpoint to inspect the raw 402." />
        <ResponseCard title="200 verified response" state={paid} empty="Pay or retry with the sandbox header to unlock the response." />
      </div>

      <section className="card p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Copyable snippets</h2>
        <Snippet label="curl unpaid" value={curlUnpaid} copied={copied} onCopy={copy} />
        <Snippet label="curl sandbox" value={curlSandbox} copied={copied} onCopy={copy} />
        <Snippet label="curl paid tx" value={curlPaid} copied={copied} onCopy={copy} />
        <Snippet label="TypeScript + viem" value={tsSnippet} copied={copied} onCopy={copy} />
        <Snippet label="Python" value={pySnippet} copied={copied} onCopy={copy} />
      </section>
    </div>
  );
}

async function waitForReceipt(chainId: number, hash: string) {
  const rpc = chainId === 8453 ? "https://mainnet.base.org" : "https://sepolia.base.org";
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const response = await fetch(rpc, {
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
  throw new Error("Timed out waiting for the payment receipt.");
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
