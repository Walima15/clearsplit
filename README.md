# ClearSplit

Base-exclusive USDC micro-invoice, split-pay, and x402 paywall for Base Sepolia. Built for Base Builder Grants Season 3 review.

ClearSplit keeps settlement non-custodial: payers approve USDC, then `ClearSplitBase` pulls and forwards every unit to the configured recipients in one transaction. Integer dust goes to the first recipient so 100% of the amount settles.

## Stack

- Solidity `contracts/ClearSplitBase.sol` with Foundry tests
- Next.js App Router, TypeScript, Tailwind, wagmi, viem
- ERC-8021 Builder Codes via `ox/erc8021`
- Free public Base Sepolia RPC and `open.er-api.com` FX quotes

## Environment

Copy `.env.example` and set:

- `NEXT_PUBLIC_CLEARSPLIT_CONTRACT` — deployed Base Sepolia address. Leave empty for sandbox review.
- `NEXT_PUBLIC_BASE_BUILDER_CODE` — defaults to `bc_placeholder`
- `NEXT_PUBLIC_X402_PAY_TO` — x402 USDC recipient

## Contracts

```bash
forge test -vv
```

Deploy to Base Sepolia only:

```bash
forge script script/DeployBaseSepolia.s.sol:DeployBaseSepolia \
  --rpc-url https://sepolia.base.org --broadcast
```

`script/DeployBaseMainnet.s.sol` is included for later use. Do not broadcast it unless a human explicitly requests a Base Mainnet deploy.

Canonical tokens:

- Base Sepolia USDC: `0x036CbD53842c5426634e7929541eC2318f3dCF7e` (chain `84532`)
- Base Mainnet USDC: `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` (chain `8453`)

## App

```bash
npm install
npm run dev
npm run typecheck
npm run build
```

Flows:

- `/` create an invoice or direct split and generate `/pay?data=...`
- `/pay` checkout, sandbox mode, receipt, ERC-8021 inspection
- `/x402` agent console against `/api/x402/fx-insight`
- `/grants` Base Sepolia metrics, Builder Code status, faucets

Sandbox header for the paywall:

```bash
curl -i http://127.0.0.1:3000/api/x402/fx-insight
curl -i -H 'X-ClearSplit-Demo: sandbox' http://127.0.0.1:3000/api/x402/fx-insight
```

## Attribution

Every wallet write appends the ERC-8021 suffix from `NEXT_PUBLIC_BASE_BUILDER_CODE`. The inspector shows the live suffix and the Base Registry reference `0x000000BC7E6457e610fe52Dcc0ca5b3ce59C8E80`.
