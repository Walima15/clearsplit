import {
  BASE_MAINNET_CHAIN_ID,
  BASE_MAINNET_USDC,
  BASE_SEPOLIA_CHAIN_ID,
  BASE_SEPOLIA_USDC,
  X402_PRICE_UNITS,
  x402PayTo,
} from "./chains";

export const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
export const DEMO_HEADER = "x-clearsplit-demo";
export const PAYMENT_TX_HEADER = "x-payment-tx";
export const SPLIT_TX_HEADER = "x-split-tx";

export type PaymentRequiredBody = {
  x402Version: 2;
  error: string;
  resource: {
    url: string;
    description: string;
    mimeType: string;
    serviceName: string;
  };
  accepts: Array<{
    scheme: "exact";
    network: "eip155:84532" | "eip155:8453";
    amount: string;
    asset: string;
    payTo: string;
    maxTimeoutSeconds: number;
    extra: { name: string; version: string };
  }>;
  extensions: {
    clearsplit: {
      settlement: "tx-hash";
      paymentTxHeader: string;
      demoHeader: string;
      chainIds: number[];
    };
  };
};

export function paymentRequiredBody(
  resourceUrl: string,
  error: string,
  description = "Live ZMW/USD quote plus Base fee and settlement telemetry",
  serviceName = "ClearSplit FX Insight",
): PaymentRequiredBody {
  return {
    x402Version: 2,
    error,
    resource: {
      url: resourceUrl,
      description,
      mimeType: "application/json",
      serviceName,
    },
    accepts: [
      {
        scheme: "exact",
        network: "eip155:84532",
        amount: X402_PRICE_UNITS.toString(),
        asset: BASE_SEPOLIA_USDC,
        payTo: x402PayTo(),
        maxTimeoutSeconds: 300,
        extra: { name: "USDC", version: "2" },
      },
      {
        scheme: "exact",
        network: "eip155:8453",
        amount: X402_PRICE_UNITS.toString(),
        asset: BASE_MAINNET_USDC,
        payTo: x402PayTo(),
        maxTimeoutSeconds: 300,
        extra: { name: "USDC", version: "2" },
      },
    ],
    extensions: {
      clearsplit: {
        settlement: "tx-hash",
        paymentTxHeader: "X-PAYMENT-TX",
        demoHeader: "X-ClearSplit-Demo: sandbox",
        chainIds: [BASE_SEPOLIA_CHAIN_ID, BASE_MAINNET_CHAIN_ID],
      },
    },
  };
}

export function encodePaymentRequired(body: PaymentRequiredBody): string {
  return Buffer.from(JSON.stringify(body), "utf8").toString("base64");
}

export function isTxHash(value: string | null): value is `0x${string}` {
  return Boolean(value && /^0x[a-fA-F0-9]{64}$/.test(value));
}

export function topicAddress(topic: string): string {
  return `0x${topic.slice(-40)}`.toLowerCase();
}
