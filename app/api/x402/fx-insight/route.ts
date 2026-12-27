import { NextRequest, NextResponse } from "next/server";
import { FALLBACK_FX, type FxQuote } from "@/lib/fx";
import {
  BASE_SEPOLIA_CHAIN_ID,
  BASE_SEPOLIA_USDC,
  X402_PRICE_UNITS,
  x402PayTo,
} from "@/lib/chains";
import { baseSepoliaRpc } from "@/lib/rpc";
import {
  DEMO_HEADER,
  PAYMENT_TX_HEADER,
  TRANSFER_TOPIC,
  encodePaymentRequired,
  isTxHash,
  paymentRequiredBody,
  topicAddress,
} from "@/lib/x402";

export const dynamic = "force-dynamic";

type ReceiptLog = {
  address: string;
  topics: string[];
  data: string;
};

type Receipt = {
  status: string;
  blockNumber: string;
  gasUsed: string;
  effectiveGasPrice?: string;
  logs: ReceiptLog[];
};

const usedPayments = new Set<string>();

function resourceUrl(request: NextRequest): string {
  const url = new URL(request.url);
  return `${url.origin}${url.pathname}`;
}

function unpaid(request: NextRequest, error: string, status = 402) {
  const body = paymentRequiredBody(resourceUrl(request), error);
  return NextResponse.json(body, {
    status,
    headers: {
      "PAYMENT-REQUIRED": encodePaymentRequired(body),
      "Cache-Control": "no-store",
    },
  });
}

async function loadFx(): Promise<FxQuote> {
  try {
    const response = await fetch("https://open.er-api.com/v6/latest/USD", {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return FALLBACK_FX;
    const payload = (await response.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: { ZMW?: number };
    };
    if (payload.result !== "success" || typeof payload.rates?.ZMW !== "number") return FALLBACK_FX;
    return {
      zmwPerUsd: payload.rates.ZMW,
      source: "open.er-api.com",
      updatedAt: payload.time_last_update_utc ?? new Date().toISOString(),
      provider: "ExchangeRate-API open endpoint",
    };
  } catch {
    return FALLBACK_FX;
  }
}

async function telemetry() {
  const [blockHex, gasHex, chainHex] = await Promise.all([
    baseSepoliaRpc<string>("eth_blockNumber"),
    baseSepoliaRpc<string>("eth_gasPrice"),
    baseSepoliaRpc<string>("eth_chainId"),
  ]);
  return {
    chainId: Number.parseInt(chainHex, 16),
    blockNumber: Number.parseInt(blockHex, 16),
    gasPriceWei: BigInt(gasHex).toString(),
  };
}

function extractTxHash(request: NextRequest): string | null {
  const direct = request.headers.get(PAYMENT_TX_HEADER) ?? request.headers.get("x-payment");
  if (direct) return direct.trim();

  const signature = request.headers.get("payment-signature");
  if (!signature) return null;
  try {
    const decoded = JSON.parse(Buffer.from(signature, "base64").toString("utf8")) as {
      txHash?: string;
      payload?: { txHash?: string };
    };
    return decoded.txHash ?? decoded.payload?.txHash ?? null;
  } catch {
    return signature.trim();
  }
}

async function verifyUsdcPayment(txHash: `0x${string}`) {
  const receipt = await baseSepoliaRpc<Receipt | null>("eth_getTransactionReceipt", [txHash]);
  if (!receipt) {
    return { ok: false as const, error: "Transaction receipt not found on Base Sepolia." };
  }
  if (receipt.status !== "0x1") {
    return { ok: false as const, error: "Transaction failed on Base Sepolia." };
  }

  const payTo = x402PayTo().toLowerCase();
  const usdc = BASE_SEPOLIA_USDC.toLowerCase();
  let paid = 0n;
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== usdc) continue;
    if ((log.topics[0] ?? "").toLowerCase() !== TRANSFER_TOPIC) continue;
    if (log.topics.length < 3) continue;
    if (topicAddress(log.topics[2]) !== payTo) continue;
    paid += BigInt(log.data);
  }

  if (paid < X402_PRICE_UNITS) {
    return {
      ok: false as const,
      error: `Expected at least ${X402_PRICE_UNITS.toString()} USDC units to ${x402PayTo()}.`,
    };
  }

  return {
    ok: true as const,
    paid: paid.toString(),
    blockNumber: Number.parseInt(receipt.blockNumber, 16),
    gasUsed: BigInt(receipt.gasUsed).toString(),
    effectiveGasPrice: receipt.effectiveGasPrice ? BigInt(receipt.effectiveGasPrice).toString() : null,
  };
}

async function paidResponse(
  request: NextRequest,
  settlement: Record<string, unknown>,
) {
  const [fx, chain] = await Promise.all([loadFx(), telemetry().catch(() => null)]);
  const body = {
    ok: true,
    product: "ClearSplit FX Insight",
    priceUsdc: "0.05",
    fx,
    zmwPerUsdc: fx.zmwPerUsd,
    settlement,
    baseSepolia: chain,
    generatedAt: new Date().toISOString(),
  };
  const settlementHeader = Buffer.from(JSON.stringify(settlement), "utf8").toString("base64");
  return NextResponse.json(body, {
    status: 200,
    headers: {
      "PAYMENT-RESPONSE": settlementHeader,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: NextRequest) {
  const demo = request.headers.get(DEMO_HEADER)?.trim().toLowerCase();
  if (demo === "sandbox") {
    return paidResponse(request, {
      success: true,
      demo: true,
      network: `eip155:${BASE_SEPOLIA_CHAIN_ID}`,
      note: "Sandbox settlement. No USDC moved. Use a real Base Sepolia transfer for live verification.",
    });
  }

  const txHash = extractTxHash(request);
  if (!txHash) {
    return unpaid(request, "PAYMENT-SIGNATURE or X-PAYMENT-TX header is required");
  }
  if (!isTxHash(txHash)) {
    return unpaid(request, "Payment proof must be a 32-byte transaction hash.");
  }

  const normalized = txHash.toLowerCase();
  if (usedPayments.has(normalized)) {
    return unpaid(request, "This payment transaction has already been redeemed.");
  }

  try {
    const verified = await verifyUsdcPayment(txHash);
    if (!verified.ok) {
      return unpaid(request, verified.error);
    }
    usedPayments.add(normalized);
    return paidResponse(request, {
      success: true,
      demo: false,
      transaction: txHash,
      network: `eip155:${BASE_SEPOLIA_CHAIN_ID}`,
      payerAsset: BASE_SEPOLIA_USDC,
      payTo: x402PayTo(),
      amountUnits: verified.paid,
      blockNumber: verified.blockNumber,
      gasUsed: verified.gasUsed,
      effectiveGasPrice: verified.effectiveGasPrice,
    });
  } catch (error) {
    return unpaid(
      request,
      error instanceof Error ? error.message : "Unable to verify payment on Base Sepolia.",
    );
  }
}
