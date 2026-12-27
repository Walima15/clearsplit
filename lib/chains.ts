import { getAddress } from "viem";

export const BASE_SEPOLIA_CHAIN_ID = 84532;
export const BASE_MAINNET_CHAIN_ID = 8453;

export type SupportedChainId = typeof BASE_SEPOLIA_CHAIN_ID | typeof BASE_MAINNET_CHAIN_ID;

export const BASE_SEPOLIA_RPC = "https://sepolia.base.org";
export const BASE_MAINNET_RPC = "https://mainnet.base.org";

export const BASE_SEPOLIA_USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e" as const;
export const BASE_MAINNET_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;

export const BASESCAN_SEPOLIA = "https://sepolia.basescan.org";
export const BASESCAN_MAINNET = "https://basescan.org";
export const BUILDER_CODE_REGISTRY = "0x000000BC7E6457e610fe52Dcc0ca5b3ce59C8E80" as const;

export const DEMO_MERCHANT = "0xD34c1cE32B1Fa733222b77b8C73a84470d0517FF" as const;
export const DEMO_PARTNER = "0x1111111111111111111111111111111111111111" as const;
export const DEMO_COMMUNITY = "0x2222222222222222222222222222222222222222" as const;

export const USDC_DECIMALS = 6;
export const BPS_DENOMINATOR = 10_000;
export const MAX_RECIPIENTS = 10;

export const X402_PRICE_UNITS = 50_000n; // 0.05 USDC
export const X402_PRICE_USDC = "0.05";

export const SUPPORTED_CHAIN_IDS: SupportedChainId[] = [BASE_SEPOLIA_CHAIN_ID, BASE_MAINNET_CHAIN_ID];

export function isSupportedChainId(value: number): value is SupportedChainId {
  return value === BASE_SEPOLIA_CHAIN_ID || value === BASE_MAINNET_CHAIN_ID;
}

export function networkName(chainId: number): string {
  return chainId === BASE_MAINNET_CHAIN_ID ? "Base" : "Base Sepolia";
}

export function rpcUrl(chainId: number): string {
  return chainId === BASE_MAINNET_CHAIN_ID ? BASE_MAINNET_RPC : BASE_SEPOLIA_RPC;
}

export function usdcAddress(chainId: number): `0x${string}` {
  return chainId === BASE_MAINNET_CHAIN_ID ? BASE_MAINNET_USDC : BASE_SEPOLIA_USDC;
}

export function basescanOrigin(chainId: number): string {
  return chainId === BASE_MAINNET_CHAIN_ID ? BASESCAN_MAINNET : BASESCAN_SEPOLIA;
}

function parseAddress(value: string | undefined): `0x${string}` | null {
  const trimmed = value?.trim();
  if (!trimmed || !/^0x[a-fA-F0-9]{40}$/.test(trimmed)) return null;
  return getAddress(trimmed);
}

export function contractAddress(chainId: number = BASE_SEPOLIA_CHAIN_ID): `0x${string}` | null {
  if (chainId === BASE_MAINNET_CHAIN_ID) {
    return parseAddress(process.env.NEXT_PUBLIC_CLEARSPLIT_CONTRACT_MAINNET);
  }
  return parseAddress(process.env.NEXT_PUBLIC_CLEARSPLIT_CONTRACT);
}

export function x402PayTo(): `0x${string}` {
  return parseAddress(process.env.NEXT_PUBLIC_X402_PAY_TO) ?? getAddress(DEMO_MERCHANT);
}

export function basescanTx(hash: string, chainId: number = BASE_SEPOLIA_CHAIN_ID): string {
  return `${basescanOrigin(chainId)}/tx/${hash}`;
}

export function basescanAddress(address: string, chainId: number = BASE_SEPOLIA_CHAIN_ID): string {
  return `${basescanOrigin(chainId)}/address/${address}`;
}
