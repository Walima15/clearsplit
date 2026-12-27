"use client";

import { useEffect, useState } from "react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { BASE_SEPOLIA_CHAIN_ID } from "@/lib/chains";
import { shortAddress } from "@/lib/format";

export function WalletButton() {
  const [mounted, setMounted] = useState(false);
  const { address, isConnected, chainId } = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const [open, setOpen] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className="h-10 w-32 rounded-[10px] border border-line bg-white" />;
  }

  if (isConnected && address) {
    const wrongChain = chainId !== BASE_SEPOLIA_CHAIN_ID;
    return (
      <div className="flex items-center gap-2">
        {wrongChain ? (
          <button
            className="btn-primary px-3 py-2 text-sm"
            onClick={() => switchChain({ chainId: BASE_SEPOLIA_CHAIN_ID })}
          >
            Switch to Base Sepolia
          </button>
        ) : null}
        <button className="btn-secondary px-3 py-2 text-sm tabular" onClick={() => disconnect()}>
          {shortAddress(address)}
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <button className="btn-primary px-3 py-2 text-sm" onClick={() => setOpen((value) => !value)}>
        {isPending ? "Connecting…" : "Connect wallet"}
      </button>
      {open ? (
        <div className="card absolute right-0 z-20 mt-2 w-56 p-2">
          {connectors.map((connector) => (
            <button
              key={connector.uid}
              className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-canvas"
              onClick={() => {
                connect({ connector, chainId: BASE_SEPOLIA_CHAIN_ID });
                setOpen(false);
              }}
            >
              {connector.name}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
