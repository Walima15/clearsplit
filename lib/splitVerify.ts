import { toFunctionSelector } from "viem";
import { builderCode, decodeSchema0Codes, suffixEndsWithMarker } from "./attribution";
import { findReceipt, findTransaction } from "./payment";

const PAY_INVOICE = toFunctionSelector("payInvoice(bytes32)");
const DIRECT_SPLIT = toFunctionSelector("directSplitPay(address[],uint16[],uint256,bytes32)");

export async function verifySplitTransaction(txHash: `0x${string}`) {
  const [txFound, receiptFound] = await Promise.all([findTransaction(txHash), findReceipt(txHash)]);
  if (!txFound || !receiptFound) {
    return { ok: false as const, error: "Split-pay transaction not found on Base or Base Sepolia." };
  }
  if (receiptFound.receipt.status !== "0x1") {
    return { ok: false as const, error: "Split-pay transaction failed." };
  }

  const input = txFound.transaction.input ?? "0x";
  const selector = input.slice(0, 10).toLowerCase();
  const method = selector === PAY_INVOICE ? "payInvoice" : selector === DIRECT_SPLIT ? "directSplitPay" : "unknown";
  const suffixPresent = suffixEndsWithMarker(input);
  const codes = decodeSchema0Codes(input);
  const attributed = codes.includes(builderCode());

  return {
    ok: method !== "unknown" && suffixPresent && attributed,
    chainId: txFound.chainId,
    transaction: txHash,
    from: txFound.transaction.from,
    to: txFound.transaction.to,
    method,
    builderCode: builderCode(),
    decodedCodes: codes,
    erc8021Suffix: suffixPresent,
    attributed,
    blockNumber: Number.parseInt(receiptFound.receipt.blockNumber, 16),
    error:
      method === "unknown"
        ? "Transaction is not a ClearSplit payInvoice or directSplitPay call."
        : !suffixPresent || !attributed
          ? "Transaction calldata is missing the ERC-8021 bc_eubsnhu1 suffix."
          : undefined,
  };
}
