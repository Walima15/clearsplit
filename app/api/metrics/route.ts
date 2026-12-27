import { NextRequest, NextResponse } from "next/server";
import {
  BASE_MAINNET_CHAIN_ID,
  BASE_SEPOLIA_CHAIN_ID,
  BUILDER_CODE_REGISTRY,
  contractAddress,
  isSupportedChainId,
  networkName,
  usdcAddress,
} from "@/lib/chains";
import { DEFAULT_BUILDER_CODE, builderCode, dataSuffix, isPlaceholderBuilderCode } from "@/lib/attribution";
import { baseRpc } from "@/lib/rpc";

export const dynamic = "force-dynamic";

async function readNetwork(chainId: number) {
  const [chainIdHex, blockHex, gasHex] = await Promise.all([
    baseRpc<string>(chainId, "eth_chainId"),
    baseRpc<string>(chainId, "eth_blockNumber"),
    baseRpc<string>(chainId, "eth_gasPrice"),
  ]);
  const contract = contractAddress(chainId);
  let contractCode: string | null = null;
  if (contract) {
    contractCode = await baseRpc<string>(chainId, "eth_getCode", [contract, "latest"]);
  }
  const registryCode = await baseRpc<string>(chainId, "eth_getCode", [BUILDER_CODE_REGISTRY, "latest"]);
  return {
    network: networkName(chainId),
    chainId: Number.parseInt(chainIdHex, 16),
    expectedChainId: chainId,
    blockNumber: Number.parseInt(blockHex, 16),
    gasPriceWei: BigInt(gasHex).toString(),
    usdc: usdcAddress(chainId),
    contract,
    contractDeployed: Boolean(contractCode && contractCode !== "0x"),
    registryHasCode: Boolean(registryCode && registryCode !== "0x"),
  };
}

export async function GET(request: NextRequest) {
  const requested = Number(request.nextUrl.searchParams.get("chainId") ?? BASE_SEPOLIA_CHAIN_ID);
  const chainId = isSupportedChainId(requested) ? requested : BASE_SEPOLIA_CHAIN_ID;

  try {
    const [primary, sepolia, mainnet] = await Promise.all([
      readNetwork(chainId),
      readNetwork(BASE_SEPOLIA_CHAIN_ID),
      readNetwork(BASE_MAINNET_CHAIN_ID).catch(() => null),
    ]);

    return NextResponse.json({
      ...primary,
      builderCode: builderCode(),
      builderCodePlaceholder: isPlaceholderBuilderCode(),
      builderCodeRegistered: builderCode() === DEFAULT_BUILDER_CODE,
      attributionNote:
        "Onchain minting is currently paused by Base. Attribution tracks automatically via ERC-8021 calldata.",
      dataSuffix: dataSuffix(),
      registry: BUILDER_CODE_REGISTRY,
      networks: { sepolia, mainnet },
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unable to read Base metrics",
      },
      { status: 502 },
    );
  }
}
