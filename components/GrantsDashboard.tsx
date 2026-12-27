"use client";

import { useEffect, useState } from "react";
import {
  BASE_SEPOLIA_USDC,
  BUILDER_CODE_REGISTRY,
  basescanAddress,
  contractAddress,
} from "@/lib/chains";
import { builderCode, dataSuffix, isPlaceholderBuilderCode, isRegisteredDashboardCode } from "@/lib/attribution";

type Metrics = {
  chainId: number;
  blockNumber: number;
  gasPriceWei: string;
  contract: string | null;
  contractDeployed: boolean;
  builderCode: string;
  builderCodePlaceholder: boolean;
  dataSuffix: string;
  registryHasCode: boolean;
  fetchedAt: string;
  error?: string;
};

const CHECKLIST = [
  "ClearSplitBase.sol compiled and Foundry tests passing",
  "Base Sepolia deploy script targets chain 84532 and USDC 0x036C…CF7e",
  "Base Mainnet script present and unused",
  "NEXT_PUBLIC_CLEARSPLIT_CONTRACT kept configurable",
  "ERC-8021 dataSuffix attached to writes and ERC-5792 sendCalls",
  "x402 /api/x402/fx-insight returns 402 unpaid and 200 after proof",
  "ZMW quoting uses the free open.er-api.com endpoint with fallback",
  "Sandbox mode lets reviewers finish the flow without a wallet",
];

export function GrantsDashboard() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const contract = contractAddress();
  const placeholder = isPlaceholderBuilderCode();
  const registered = isRegisteredDashboardCode();

  useEffect(() => {
    fetch("/api/metrics", { cache: "no-store" })
      .then((response) => response.json())
      .then(setMetrics)
      .catch(() => setMetrics({ error: "Unable to load Base Sepolia metrics" } as Metrics));
  }, []);

  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Grant Readiness & Analytics</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Base Builder Grants Season 3 checklist</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
          ClearSplit is prepared for Base Sepolia review: non-custodial USDC settlement, Builder Code attribution,
          and a working x402 paywall. Mainnet deployment is intentionally out of scope for this build.
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <Metric label="Base Sepolia block" value={metrics?.blockNumber ? metrics.blockNumber.toLocaleString("en-US") : "—"} />
        <Metric label="Chain ID" value={metrics?.chainId ? String(metrics.chainId) : "84532"} />
        <Metric
          label="Gas price"
          value={metrics?.gasPriceWei ? `${(Number(metrics.gasPriceWei) / 1e9).toFixed(3)} gwei` : "—"}
        />
      </div>

      <section className="card p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Builder Code status</h2>
        <dl className="mt-4 grid gap-3 text-sm md:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">Active code</dt>
            <dd className="tabular">{builderCode()}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Status</dt>
            <dd>
              {placeholder
                ? "Placeholder — swap in your base.dev code before Mainnet"
                : registered
                  ? "Live registered Base Dashboard Builder Code"
                  : "Live Builder Code configured"}
            </dd>
          </div>
          <div className="md:col-span-2">
            <dt className="text-xs text-muted">dataSuffix</dt>
            <dd className="break-all tabular text-xs">{dataSuffix()}</dd>
          </div>
          <div className="md:col-span-2">
            <dt className="text-xs text-muted">Registry</dt>
            <dd>
              <a className="text-cobalt hover:underline" href={`https://basescan.org/address/${BUILDER_CODE_REGISTRY}`} target="_blank" rel="noreferrer">
                {BUILDER_CODE_REGISTRY}
              </a>
              <span className="mt-1 block text-xs text-muted">
                Onchain minting is currently paused by Base. Attribution tracks automatically via ERC-8021 calldata.
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <section className="card p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Contract verification</h2>
        <ul className="mt-4 space-y-2 text-sm">
          <li>USDC: <a className="text-cobalt hover:underline" href={basescanAddress(BASE_SEPOLIA_USDC)} target="_blank" rel="noreferrer">{BASE_SEPOLIA_USDC}</a></li>
          <li>ClearSplit contract: {contract ? <a className="text-cobalt hover:underline" href={basescanAddress(contract)} target="_blank" rel="noreferrer">{contract}</a> : "Unset — sandbox mode"}</li>
          <li>Deployed bytecode: {metrics?.contractDeployed ? "Detected on Base Sepolia" : "Not configured or not yet deployed"}</li>
        </ul>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-muted">
          {CHECKLIST.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </section>

      <section className="card p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Base Sepolia faucets</h2>
        <ul className="mt-4 space-y-2 text-sm">
          <li>
            <a className="text-cobalt hover:underline" href="https://portal.cdp.coinbase.com/products/faucet" target="_blank" rel="noreferrer">
              portal.cdp.coinbase.com/products/faucet
            </a>
            {" "}— Base Sepolia ETH and USDC
          </li>
          <li>
            <a className="text-cobalt hover:underline" href="https://faucet.circle.com/" target="_blank" rel="noreferrer">
              Circle USDC faucet
            </a>
            {" "}— public Base Sepolia USDC
          </li>
        </ul>
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <section className="card p-5">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular">{value}</p>
    </section>
  );
}
