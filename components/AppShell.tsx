"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletButton } from "./WalletButton";
import { AttributionInspector } from "./AttributionInspector";
import { contractAddress } from "@/lib/chains";

const NAV = [
  { href: "/", label: "Create" },
  { href: "/pay", label: "Pay" },
  { href: "/x402", label: "x402" },
  { href: "/grants", label: "Grants" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const liveContract = Boolean(contractAddress());

  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-cobalt text-sm font-semibold text-white">
              CS
            </span>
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
                  className={`rounded-lg px-3 py-2 text-sm ${
                    active ? "bg-cobalt-soft text-cobalt" : "text-muted hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <WalletButton />
        </div>
        <div className="border-t border-line bg-canvas px-4 py-2 text-xs text-muted sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1">
            <span>Base Sepolia · chain 84532</span>
            <span>{liveContract ? "Live contract configured" : "Interactive Demo / Sandbox Mode available"}</span>
            <span>Non-custodial USDC settlement</span>
          </div>
        </div>
      </header>
      <main className="mx-auto min-w-0 max-w-6xl px-4 py-8 sm:px-6">{children}</main>
      <div className="mx-auto min-w-0 max-w-6xl px-4 pb-24 sm:px-6 md:pb-10">
        <AttributionInspector />
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white md:hidden">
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
