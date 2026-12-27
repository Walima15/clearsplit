# ClearSplit

ClearSplit is a Base-exclusive USDC micro-invoice, split-pay, and x402 paywall. Merchants quote in USDC or Zambian Kwacha, split one payment across up to 10 recipients, and settle non-custodially on Base. The app is prepared for Base Builder Grants Season 3 review and currently targets Base Sepolia.

Live preview: [https://clearsplit.apps.grok.bot](https://clearsplit.apps.grok.bot)

## Overview

Payers approve USDC, then `ClearSplitBase` pulls the invoice amount and forwards every unit to the configured recipients in the same transaction. The contract never holds funds. Integer division dust is credited to the first recipient so 100% of the amount settles.

The web app includes:

- Invoice and split-pay creation with live USD/ZMW quoting
- Shareable stateless payment links at `/pay?data=...`
- Payer checkout, receipts, and an Interactive Demo / Sandbox Mode for review without a wallet
- ERC-8021 Builder Code attribution on wallet writes
- An x402 agent console backed by `GET /api/x402/fx-insight`
- A grant-readiness view with Base Sepolia metrics and faucet links

## Stack

- Solidity `contracts/ClearSplitBase.sol` with Foundry tests
- Next.js App Router, TypeScript, Tailwind CSS, wagmi, and viem
- ERC-8021 Builder Codes via `ox/erc8021`
- Public Base Sepolia RPC `https://sepolia.base.org`
- Keyless FX quotes from `https://open.er-api.com/v6/latest/USD`

## Environment

Copy `.env.example` to `.env.local` for local development. Do not commit `.env` files.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_CLEARSPLIT_CONTRACT` | Deployed ClearSplitBase address. Leave empty to keep sandbox review enabled. |
| `NEXT_PUBLIC_BASE_BUILDER_CODE` | Base Builder Code. Defaults to the registered code `bc_eubsnhu1`. |
| `NEXT_PUBLIC_X402_PAY_TO` | Base Sepolia address that receives the x402 USDC payment. |

## Contract tests

Install [Foundry](https://book.getfoundry.sh/getting-started/installation), then initialize submodules and run the suite:

```bash
git submodule update --init --recursive
forge test -vv
```

The tests cover invoice creation and payment, direct split-pay, remainder dust, expiry, cancellation, reentrancy, invalid inputs, and multi-recipient settlement.

## ERC-8021 Builder Codes

ClearSplit is registered on Base Dashboard with Builder Code `bc_eubsnhu1`. The app treats that code as a live registered Base Dashboard Builder Code. `NEXT_PUBLIC_BASE_BUILDER_CODE` can override it.

1. The default Builder Code is `bc_eubsnhu1`.
2. ClearSplit builds the ERC-8021 suffix with `Attribution.toDataSuffix({ codes: [builderCode] })` from `ox/erc8021`. For `bc_eubsnhu1` the suffix is `0x62635f657562736e6875310b0080218021802180218021802180218021`.
3. Every wagmi write passes that suffix as `dataSuffix`. ERC-5792 `wallet_sendCalls` batches pass it as `capabilities.dataSuffix` for Coinbase Smart Wallet and the Base App.
4. The in-app inspector and `/grants` show `bc_eubsnhu1`, the live suffix hex, and the Base Registry reference `0x000000BC7E6457e610fe52Dcc0ca5b3ce59C8E80`.

The suffix ends with the 16-byte ERC-8021 marker `0x80218021802180218021802180218021`. Onchain minting is currently paused by Base. Attribution tracks automatically via ERC-8021 calldata, so a paused registry mint does not stop ClearSplit activity from being credited.

## Deployment

Deploy scripts read `PRIVATE_KEY` from the environment. Never commit a private key.

### Base Sepolia

Chain ID `84532`. USDC: `0x036CbD53842c5426634e7929541eC2318f3dCF7e`.

```bash
forge script script/DeployBaseSepolia.s.sol:DeployBaseSepolia \
  --rpc-url https://sepolia.base.org \
  --broadcast
```

Set `NEXT_PUBLIC_CLEARSPLIT_CONTRACT` to the deployed address.

Faucets:

- [Coinbase Developer Platform faucet](https://portal.cdp.coinbase.com/products/faucet)
- [Circle USDC faucet](https://faucet.circle.com/)

### Base Mainnet

Chain ID `8453`. USDC: `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`.

`script/DeployBaseMainnet.s.sol` is included for a later mainnet release. Do not broadcast it until a Base Mainnet deploy is explicitly requested.

```bash
forge script script/DeployBaseMainnet.s.sol:DeployBaseMainnet \
  --rpc-url https://mainnet.base.org \
  --broadcast
```

## App

```bash
npm install
npm run dev
npm run typecheck
npm run build
```

| Route | Purpose |
| --- | --- |
| `/` | Create an invoice or direct split and generate a payment link |
| `/pay` | Checkout, sandbox settlement, receipt, and ERC-8021 inspection |
| `/x402` | Agent console for the FX insight paywall |
| `/grants` | Base Sepolia metrics, Builder Code status, and faucets |

Unpaid and sandbox x402 requests:

```bash
curl -i http://127.0.0.1:3000/api/x402/fx-insight
curl -i -H 'X-ClearSplit-Demo: sandbox' http://127.0.0.1:3000/api/x402/fx-insight
```

A live payment retry sends the Base Sepolia USDC transfer hash in `X-PAYMENT-TX`. The API verifies that transfer through the public Base Sepolia RPC before returning the paid FX insight.
