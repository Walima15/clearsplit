"use client";

import { useMemo, useState } from "react";
import { BUILDER_CODE_REGISTRY } from "@/lib/chains";
import {
  builderCode,
  dataSuffix,
  decodeSchema0Codes,
  isPlaceholderBuilderCode,
  isRegisteredDashboardCode,
  suffixEndsWithMarker,
} from "@/lib/attribution";

export function AttributionInspector({ calldata }: { calldata?: string }) {
  const code = builderCode();
  const suffix = dataSuffix();
  const placeholder = isPlaceholderBuilderCode(code);
  const registered = isRegisteredDashboardCode(code);
  const decoded = useMemo(() => decodeSchema0Codes(suffix), [suffix]);
  const [copied, setCopied] = useState(false);

  async function copySuffix() {
    await navigator.clipboard.writeText(suffix);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Builder Code & Attribution Inspector</p>
          <h2 className="mt-1 text-lg font-semibold">ERC-8021 suffix on every ClearSplit write</h2>
        </div>
        {placeholder ? (
          <span className="rounded-full bg-[#fff6e0] px-3 py-1 text-xs font-semibold text-warn">
            Placeholder — swap in your base.dev code before Mainnet
          </span>
        ) : (
          <span className="rounded-full bg-[#e7f6ee] px-3 py-1 text-xs font-semibold text-success">
            {registered ? "Live registered Base Dashboard Builder Code" : "Live Builder Code"}
          </span>
        )}
      </div>

      <dl className="mt-5 grid gap-4 md:grid-cols-2">
        <div>
          <dt className="text-xs text-muted">Active Builder Code</dt>
          <dd className="mt-1 tabular text-sm">{code}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Decoded schema 0 codes</dt>
          <dd className="mt-1 tabular text-sm">{decoded.join(", ") || "—"}</dd>
        </div>
        <div className="md:col-span-2">
          <dt className="text-xs text-muted">Live ERC-8021 dataSuffix</dt>
          <dd className="mt-1 break-all tabular text-xs leading-6">{suffix}</dd>
          <p className="mt-1 text-xs text-muted">
            Trailing marker {suffixEndsWithMarker(suffix) ? "matches 0x8021…8021" : "missing"}.
          </p>
        </div>
        <div className="md:col-span-2">
          <dt className="text-xs text-muted">Onchain Base Registry check</dt>
          <dd className="mt-1 text-sm">
            <a className="text-cobalt underline-offset-2 hover:underline" href={`https://basescan.org/address/${BUILDER_CODE_REGISTRY}`} target="_blank" rel="noreferrer">
              {BUILDER_CODE_REGISTRY}
            </a>
            <span className="mt-1 block text-xs text-muted">
              Onchain minting is currently paused by Base. Attribution tracks automatically via ERC-8021 calldata.
            </span>
          </dd>
        </div>
        {calldata ? (
          <div className="md:col-span-2">
            <dt className="text-xs text-muted">Inspected calldata</dt>
            <dd className="mt-1 break-all tabular text-xs leading-6">{calldata}</dd>
          </div>
        ) : null}
      </dl>

      <button className="btn-secondary mt-5 px-3 py-2 text-sm" onClick={copySuffix}>
        {copied ? "Copied suffix" : "Copy dataSuffix"}
      </button>
    </section>
  );
}
