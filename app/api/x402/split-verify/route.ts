import { NextRequest, NextResponse } from "next/server";
import { builderCode, dataSuffix } from "@/lib/attribution";
import { BASE_SEPOLIA_CHAIN_ID } from "@/lib/chains";
import { verifyUsdcPayment } from "@/lib/payment";
import { verifySplitTransaction } from "@/lib/splitVerify";
import {
  DEMO_HEADER,
  PAYMENT_TX_HEADER,
  SPLIT_TX_HEADER,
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

function unpaid(request: NextRequest, error: string) {
  const body = paymentRequiredBody(
    resourceUrl(request),
    error,
    "Verify a ClearSplit split-pay transaction and ERC-8021 Builder Code suffix",
    "ClearSplit Split Verify",
  );
  return NextResponse.json(body, {
    status: 402,
    headers: {
      "PAYMENT-REQUIRED": encodePaymentRequired(body),
      "Cache-Control": "no-store",
    },
  });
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

function extractSplitTx(request: NextRequest): string | null {
  return (
    request.nextUrl.searchParams.get("splitTx") ??
    request.headers.get(SPLIT_TX_HEADER) ??
    request.headers.get("x-clearsplit-split-tx")
  );
}

function paid(body: Record<string, unknown>) {
  return NextResponse.json(body, {
    status: 200,
    headers: {
      "PAYMENT-RESPONSE": Buffer.from(JSON.stringify(body.settlement ?? {}), "utf8").toString("base64"),
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: NextRequest) {
  const demo = request.headers.get(DEMO_HEADER)?.trim().toLowerCase();
  const splitTx = extractSplitTx(request);

  if (demo === "sandbox") {
    return paid({
      ok: true,
      product: "ClearSplit Split Verify",
      settlement: {
        success: true,
        demo: true,
        network: `eip155:${BASE_SEPOLIA_CHAIN_ID}`,
      },
      verification: {
        ok: true,
        demo: true,
        splitTx: splitTx ?? "sandbox",
        method: "directSplitPay",
        builderCode: builderCode(),
        decodedCodes: [builderCode()],
        erc8021Suffix: true,
        attributed: true,
        dataSuffix: dataSuffix(),
        note: "Sandbox verification. Submit a real Base or Base Sepolia split-pay hash for live checks.",
      },
      generatedAt: new Date().toISOString(),
    });
  }

  const paymentTx = extractTxHash(request);
  if (!paymentTx) {
    return unpaid(request, "PAYMENT-SIGNATURE or X-PAYMENT-TX header is required");
  }
  if (!isTxHash(paymentTx)) {
    return unpaid(request, "Payment proof must be a 32-byte transaction hash.");
  }
  if (!splitTx || !isTxHash(splitTx)) {
    return NextResponse.json(
      { ok: false, error: "Provide splitTx as a query parameter or X-SPLIT-TX header." },
      { status: 400 },
    );
  }

  const normalized = paymentTx.toLowerCase();
  if (usedPayments.has(normalized)) {
    return unpaid(request, "This payment transaction has already been redeemed.");
  }

  try {
    const payment = await verifyUsdcPayment(paymentTx);
    if (!payment.ok) return unpaid(request, payment.error);
    const verification = await verifySplitTransaction(splitTx);
    usedPayments.add(normalized);
    return paid({
      ok: verification.ok,
      product: "ClearSplit Split Verify",
      settlement: {
        success: true,
        demo: false,
        transaction: paymentTx,
        network: `eip155:${payment.chainId}`,
        amountUnits: payment.paid,
      },
      verification,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return unpaid(request, error instanceof Error ? error.message : "Unable to verify the split-pay transaction.");
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
