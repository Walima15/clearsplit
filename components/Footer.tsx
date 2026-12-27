import { builderCode } from "@/lib/attribution";

export function Footer() {
  return (
    <footer className="no-print border-t border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xl space-y-2">
          <p className="font-semibold text-ink">ClearSplit</p>
          <p>
            Non-custodial USDC settlement on Base. ClearSplit never holds funds: payers approve USDC, and the
            contract forwards every unit to the configured recipients in the same transaction.
          </p>
          <p>
            Security: review the open-source contract before sending value. Preview / Test Mode does not move USDC.
            Mainnet settlement requires a deployed ClearSplitBase address.
          </p>
        </div>
        <div className="space-y-2">
          <a className="block text-cobalt hover:underline" href="https://github.com/Walima15/clearsplit" target="_blank" rel="noreferrer">
            github.com/Walima15/clearsplit
          </a>
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-canvas px-3 py-1 text-xs font-semibold text-ink">
            Builder Code {builderCode()}
          </p>
          <p className="text-xs">ERC-8021 attribution on every Base write. Onchain minting is currently paused by Base.</p>
        </div>
      </div>
    </footer>
  );
}
