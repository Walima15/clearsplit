import { NextRequest, NextResponse } from "next/server";
import { decodeEventLog, type Hex } from "viem";
import { clearSplitAbi } from "@/lib/abi";
import {
  BASE_SEPOLIA_CHAIN_ID,
  contractAddress,
  isSupportedChainId,
} from "@/lib/chains";
import { baseRpc } from "@/lib/rpc";
import type { LedgerEntry } from "@/lib/ledger";

export const dynamic = "force-dynamic";

type RpcLog = {
  address: string;
  topics: Hex[];
  data: Hex;
  transactionHash: Hex;
  blockNumber: Hex;
};

export async function GET(request: NextRequest) {
  const requested = Number(request.nextUrl.searchParams.get("chainId") ?? BASE_SEPOLIA_CHAIN_ID);
  const chainId = isSupportedChainId(requested) ? requested : BASE_SEPOLIA_CHAIN_ID;
  const contract = contractAddress(chainId);
  if (!contract) {
    return NextResponse.json({ chainId, contract: null, entries: [] });
  }

  try {
    const latestHex = await baseRpc<string>(chainId, "eth_blockNumber");
    const latest = Number.parseInt(latestHex, 16);
    const fromBlock = Math.max(0, latest - 40_000);
    const logs = await baseRpc<RpcLog[]>(chainId, "eth_getLogs", [
      {
        address: contract,
        fromBlock: `0x${fromBlock.toString(16)}`,
        toBlock: "latest",
      },
    ]);

    const entries = new Map<string, LedgerEntry>();
    for (const log of logs) {
      try {
        const decoded = decodeEventLog({
          abi: clearSplitAbi,
          data: log.data,
          topics: log.topics as [Hex, ...Hex[]],
        });
        if (decoded.eventName === "InvoiceCreated") {
          const invoiceId = decoded.args.invoiceId;
          entries.set(invoiceId.toLowerCase(), {
            id: invoiceId,
            invoiceId,
            memo: decoded.args.memoHash,
            amountUnits: decoded.args.amount.toString(),
            recipients: decoded.args.recipients.map((address, index) => ({
              address,
              bps: Number(decoded.args.bps[index] ?? 0),
            })),
            status: "unpaid",
            chainId,
            createdAt: 0,
            txHash: log.transactionHash,
            source: "onchain",
            mode: "invoice",
            attributed: true,
          });
        }
        if (decoded.eventName === "InvoicePaid") {
          const invoiceId = decoded.args.invoiceId;
          const existing = entries.get(invoiceId.toLowerCase());
          entries.set(invoiceId.toLowerCase(), {
            id: invoiceId,
            invoiceId,
            memo: existing?.memo ?? "",
            amountUnits: decoded.args.amount.toString(),
            recipients: existing?.recipients ?? [],
            status: "paid",
            chainId,
            createdAt: existing?.createdAt ?? 0,
            txHash: log.transactionHash,
            source: "onchain",
            mode: "invoice",
            attributed: true,
          });
        }
        if (decoded.eventName === "DirectSplitSettled") {
          const invoiceId = decoded.args.refHash;
          entries.set(`${invoiceId.toLowerCase()}-${log.transactionHash.toLowerCase()}`, {
            id: `${invoiceId}-${log.transactionHash}`,
            invoiceId,
            memo: "Direct split-pay",
            amountUnits: decoded.args.amount.toString(),
            recipients: decoded.args.recipients.map((address, index) => ({
              address,
              bps: Number(decoded.args.bps[index] ?? 0),
            })),
            status: "paid",
            chainId,
            createdAt: 0,
            txHash: log.transactionHash,
            source: "onchain",
            mode: "direct",
            attributed: true,
          });
        }
        if (decoded.eventName === "InvoiceCancelled") {
          const invoiceId = decoded.args.invoiceId;
          const existing = entries.get(invoiceId.toLowerCase());
          if (existing) entries.set(invoiceId.toLowerCase(), { ...existing, status: "cancelled" });
        }
      } catch {
        // Ignore unrelated logs from the same contract address.
      }
    }

    return NextResponse.json({
      chainId,
      contract,
      entries: [...entries.values()],
    });
  } catch (error) {
    return NextResponse.json(
      {
        chainId,
        contract,
        entries: [],
        error: error instanceof Error ? error.message : "Unable to read onchain ledger",
      },
      { status: 502 },
    );
  }
}
