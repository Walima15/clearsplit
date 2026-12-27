# ClearSplit

ClearSplit is a Base-exclusive USDC invoicing and split-pay product. Merchants quote in USDC or Zambian Kwacha, split one payment across up to 10 recipients, and settle non-custodially on Base Sepolia or Base Mainnet. Every wallet write carries ERC-8021 Builder Code `bc_eubsnhu1`.

Live app: [https://clearsplit.apps.grok.bot](https://clearsplit.apps.grok.bot)

Source: [https://github.com/Walima15/clearsplit](https://github.com/Walima15/clearsplit)

## Overview

Payers approve USDC, then `ClearSplitBase` pulls the invoice amount and forwards every unit to the configured recipients in the same transaction. The contract never holds funds. Integer division dust is credited to the first recipient so 100% of the amount settles.

The web app includes:

- Invoice and split-pay creation with live USD/ZMW quoting
- Saved team split templates in the browser
- Shareable payment links with a local SVG QR code, WhatsApp, X, and copy actions
- A merchant ledger with KPI cards, filters, Basescan links, and CSV export
- Payer checkout, printable receipts, and Preview / Test Mode when no wallet is connected
- ERC-8021 Builder Code attribution on wallet writes for Base Sepolia and Base Mainnet
- An x402 developer portal backed by `GET /api/x402/fx-insight` and `GET /api/x402/split-verify`
- Live onchain metrics and Base Builder readiness at `/grants`

## Stack

- Solidity `contracts/ClearSplitBase.sol` with Foundry tests
- Next.js App Router, TypeScript, Tailwind CSS, wagmi, and viem
- ERC-8021 Builder Codes via `ox/erc8021`
- Public Base RPCs `https://sepolia.base.org` and `https://mainnet.base.org`
- Keyless FX quotes from `https://open.er-api.com/v6/latest/USD`
- Local QR generation with the `qrcode` package

## Environment

Copy `.env.example` to `.env.local` for local development. Do not commit `.env` files.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_CLEARSPLIT_CONTRACT` | Deployed ClearSplitBase address on Base Sepolia. Leave empty to keep Preview / Test Mode available. |
| `NEXT_PUBLIC_CLEARSPLIT_CONTRACT_MAINNET` | Deployed ClearSplitBase address on Base Mainnet. |
| `NEXT_PUBLIC_BASE_BUILDER_CODE` | Base Builder Code. Defaults to the registered code `bc_eubsnhu1`. |
| `NEXT_PUBLIC_X402_PAY_TO` | Address that receives the x402 USDC payment. |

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
3. Every wagmi write passes that suffix as `dataSuffix` on Base Sepolia and Base Mainnet. ERC-5792 `wallet_sendCalls` batches pass it as `capabilities.dataSuffix`.
4. `/grants` shows `bc_eubsnhu1`, the live suffix hex, and the Base Registry reference `0x000000BC7E6457e610fe52Dcc0ca5b3ce59C8E80`.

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

```bash
forge script script/DeployBaseMainnet.s.sol:DeployBaseMainnet \
  --rpc-url https://mainnet.base.org \
  --broadcast
```

Set `NEXT_PUBLIC_CLEARSPLIT_CONTRACT_MAINNET` after a mainnet deploy.

### Netlify

`netlify.toml` builds the Next.js app on the free tier:

```bash
npm run build
```

Publish directory: `.next`.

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
| `/dashboard` | Merchant ledger, KPIs, filters, and CSV export |
| `/pay` | Checkout, Preview / Test Mode settlement, QR sharing, and printable receipt |
| `/x402` | Developer portal for the FX insight and split-verify paywalls |
| `/grants` | Live onchain metrics, Builder Code status, and faucets |

Unpaid and sandbox x402 requests:

```bash
curl -i http://127.0.0.1:3000/api/x402/fx-insight
curl -i -H 'X-ClearSplit-Demo: sandbox' http://127.0.0.1:3000/api/x402/fx-insight
curl -i http://127.0.0.1:3000/api/x402/split-verify
curl -i -H 'X-ClearSplit-Demo: sandbox' http://127.0.0.1:3000/api/x402/split-verify
```

A live payment retry sends the Base or Base Sepolia USDC transfer hash in `X-PAYMENT-TX`. Split verification also requires the split-pay hash in `splitTx` or `X-SPLIT-TX`. The API checks the ERC-8021 `bc_eubsnhu1` calldata suffix through public RPC.
