import {
  BASE_MAINNET_CHAIN_ID,
  BASE_SEPOLIA_CHAIN_ID,
  X402_PRICE_UNITS,
  usdcAddress,
  x402PayTo,
} from "./chains";
import { baseRpc } from "./rpc";
import { TRANSFER_TOPIC, topicAddress } from "./x402";

export type ReceiptLog = {
  address: string;
  topics: string[];
  data: string;
};

export type ChainReceipt = {
  status: string;
  blockNumber: string;
  gasUsed: string;
  effectiveGasPrice?: string;
  logs: ReceiptLog[];
};

export type ChainTransaction = {
  hash: string;
  from: string;
  to: string | null;
  input: string;
  blockNumber: string | null;
};

export async function findReceipt(txHash: `0x${string}`): Promise<{ chainId: number; receipt: ChainReceipt } | null> {
  for (const chainId of [BASE_SEPOLIA_CHAIN_ID, BASE_MAINNET_CHAIN_ID]) {
    const receipt = await baseRpc<ChainReceipt | null>(chainId, "eth_getTransactionReceipt", [txHash]);
    if (receipt) return { chainId, receipt };
  }
  return null;
}

export async function findTransaction(
  txHash: `0x${string}`,
): Promise<{ chainId: number; transaction: ChainTransaction } | null> {
  for (const chainId of [BASE_SEPOLIA_CHAIN_ID, BASE_MAINNET_CHAIN_ID]) {
    const transaction = await baseRpc<ChainTransaction | null>(chainId, "eth_getTransactionByHash", [txHash]);
    if (transaction) return { chainId, transaction };
  }
  return null;
}

export async function verifyUsdcPayment(txHash: `0x${string}`) {
  const found = await findReceipt(txHash);
  if (!found) {
    return { ok: false as const, error: "Transaction receipt not found on Base or Base Sepolia." };
  }
  if (found.receipt.status !== "0x1") {
    return { ok: false as const, error: "Transaction failed on Base." };
  }

  const payTo = x402PayTo().toLowerCase();
  const usdc = usdcAddress(found.chainId).toLowerCase();
  let paid = 0n;
  for (const log of found.receipt.logs) {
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
    chainId: found.chainId,
    paid: paid.toString(),
    blockNumber: Number.parseInt(found.receipt.blockNumber, 16),
    gasUsed: BigInt(found.receipt.gasUsed).toString(),
    effectiveGasPrice: found.receipt.effectiveGasPrice ? BigInt(found.receipt.effectiveGasPrice).toString() : null,
  };
}
