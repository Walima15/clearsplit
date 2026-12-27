import { NextResponse } from "next/server";
import {
  BASE_SEPOLIA_CHAIN_ID,
  BASE_SEPOLIA_USDC,
  BUILDER_CODE_REGISTRY,
  contractAddress,
} from "@/lib/chains";
import { DEFAULT_BUILDER_CODE, builderCode, dataSuffix, isPlaceholderBuilderCode } from "@/lib/attribution";
import { baseSepoliaRpc } from "@/lib/rpc";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [chainIdHex, blockHex, gasHex] = await Promise.all([
      baseSepoliaRpc<string>("eth_chainId"),
      baseSepoliaRpc<string>("eth_blockNumber"),
      baseSepoliaRpc<string>("eth_gasPrice"),
    ]);

    const contract = contractAddress();
    let contractCode: string | null = null;
    if (contract) {
      contractCode = await baseSepoliaRpc<string>("eth_getCode", [contract, "latest"]);
    }

    const registryCode = await baseSepoliaRpc<string>("eth_getCode", [BUILDER_CODE_REGISTRY, "latest"]);

    return NextResponse.json({
      network: "Base Sepolia",
      chainId: Number.parseInt(chainIdHex, 16),
      expectedChainId: BASE_SEPOLIA_CHAIN_ID,
      blockNumber: Number.parseInt(blockHex, 16),
      gasPriceWei: BigInt(gasHex).toString(),
      usdc: BASE_SEPOLIA_USDC,
      contract,
      contractDeployed: Boolean(contractCode && contractCode !== "0x"),
      builderCode: builderCode(),
      builderCodePlaceholder: isPlaceholderBuilderCode(),
      builderCodeRegistered: builderCode() === DEFAULT_BUILDER_CODE,
      attributionNote:
        "Onchain minting is currently paused by Base. Attribution tracks automatically via ERC-8021 calldata.",
      dataSuffix: dataSuffix(),
      registry: BUILDER_CODE_REGISTRY,
      registryHasCode: Boolean(registryCode && registryCode !== "0x"),
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unable to read Base Sepolia",
      },
      { status: 502 },
    );
  }
}
