import { NextRequest, NextResponse } from "next/server";
import { FALLBACK_FX, type FxQuote } from "@/lib/fx";
import { BASE_SEPOLIA_CHAIN_ID } from "@/lib/chains";
import { verifyUsdcPayment } from "@/lib/payment";
import { baseRpc } from "@/lib/rpc";
import {
  DEMO_HEADER,
  PAYMENT_TX_HEADER,
  encodePaymentRequired,
  isTxHash,
  paymentRequiredBody,
} from "@/lib/x402";

export const dynamic = "force-dynamic";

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

async function telemetry(chainId: number) {
  const [blockHex, gasHex, chainHex] = await Promise.all([
    baseRpc<string>(chainId, "eth_blockNumber"),
    baseRpc<string>(chainId, "eth_gasPrice"),
    baseRpc<string>(chainId, "eth_chainId"),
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

async function paidResponse(settlement: Record<string, unknown>, chainId: number) {
  const [fx, chain] = await Promise.all([loadFx(), telemetry(chainId).catch(() => null)]);
  const body = {
    ok: true,
    product: "ClearSplit FX Insight",
    priceUsdc: "0.05",
    fx,
    zmwPerUsdc: fx.zmwPerUsd,
    settlement,
    network: chain,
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
    return paidResponse(
      {
        success: true,
        demo: true,
        network: `eip155:${BASE_SEPOLIA_CHAIN_ID}`,
        note: "Sandbox settlement. No USDC moved. Use a real Base or Base Sepolia transfer for live verification.",
      },
      BASE_SEPOLIA_CHAIN_ID,
    );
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
    return paidResponse(
      {
        success: true,
        demo: false,
        transaction: txHash,
        network: `eip155:${verified.chainId}`,
        amountUnits: verified.paid,
        blockNumber: verified.blockNumber,
        gasUsed: verified.gasUsed,
        effectiveGasPrice: verified.effectiveGasPrice,
      },
      verified.chainId,
    );
  } catch (error) {
    return unpaid(request, error instanceof Error ? error.message : "Unable to verify payment on Base.");
  }
}
