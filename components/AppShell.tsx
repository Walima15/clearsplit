"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSwitchChain } from "wagmi";
import { useAppState } from "./AppState";
import { BrandMark } from "./BrandMark";
import { Footer } from "./Footer";
import { WalletButton } from "./WalletButton";
import {
  BASE_MAINNET_CHAIN_ID,
  BASE_SEPOLIA_CHAIN_ID,
  networkName,
  type SupportedChainId,
} from "@/lib/chains";

const NAV = [
  { href: "/", label: "Create" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/x402", label: "x402 API" },
  { href: "/grants", label: "Metrics" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { chainId, setChainId, previewMode, setPreviewMode, liveContract } = useAppState();
  const { switchChain } = useSwitchChain();

  function onNetworkChange(next: SupportedChainId) {
    setChainId(next);
    try {
      switchChain({ chainId: next });
    } catch {
      // Wallet may be disconnected; the app network still updates.
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="no-print sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <BrandMark />
            <span>
              <span className="block text-sm font-semibold tracking-tight">ClearSplit</span>
              <span className="block text-xs text-muted">USDC invoices on Base</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-2 text-sm transition-colors ${
                    active ? "bg-cobalt-soft text-cobalt" : "text-muted hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-2">
            <select
              className="hidden px-2 py-2 text-xs sm:block"
              value={chainId}
              aria-label="Settlement network"
              onChange={(event) => onNetworkChange(Number(event.target.value) as SupportedChainId)}
            >
              <option value={BASE_SEPOLIA_CHAIN_ID}>Base Sepolia</option>
              <option value={BASE_MAINNET_CHAIN_ID}>Base Mainnet</option>
            </select>
            <WalletButton />
          </div>
        </div>
        <div className="border-t border-line bg-canvas px-4 py-2 text-xs text-muted sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                {networkName(chainId)} · chain {chainId}
              </span>
              <span>{liveContract ? "Live contract configured" : "Share links work without a deployed contract"}</span>
              <span>Non-custodial USDC settlement</span>
            </div>
            <label className="inline-flex items-center gap-2 font-medium text-ink">
              <input
                type="checkbox"
                checked={previewMode}
                onChange={(event) => setPreviewMode(event.target.checked)}
              />
              Preview / Test Mode
            </label>
          </div>
        </div>
      </header>
      <main className="mx-auto min-w-0 max-w-6xl px-4 py-8 pb-24 sm:px-6 md:pb-8">{children}</main>
      <Footer />
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white md:hidden">
        <div className="grid grid-cols-4">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-2 py-3 text-center text-xs font-medium ${active ? "text-cobalt" : "text-muted"}`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
