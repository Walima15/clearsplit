export const BASE_SEPOLIA_CHAIN_ID = 84532;
export const BASE_MAINNET_CHAIN_ID = 8453;

export const BASE_SEPOLIA_RPC = "https://sepolia.base.org";
export const BASE_MAINNET_RPC = "https://mainnet.base.org";

export const BASE_SEPOLIA_USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e" as const;
export const BASE_MAINNET_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;

export const BASESCAN_SEPOLIA = "https://sepolia.basescan.org";
export const BUILDER_CODE_REGISTRY = "0x000000BC7E6457e610fe52Dcc0ca5b3ce59C8E80" as const;

export const DEMO_MERCHANT = "0xD34c1cE32B1Fa733222b77b8C73a84470d0517FF" as const;
export const DEMO_PARTNER = "0x1111111111111111111111111111111111111111" as const;

export const USDC_DECIMALS = 6;
export const BPS_DENOMINATOR = 10_000;
export const MAX_RECIPIENTS = 10;

export const X402_PRICE_UNITS = 50_000n; // 0.05 USDC
export const X402_PRICE_USDC = "0.05";

export function contractAddress(): `0x${string}` | null {
  const value = process.env.NEXT_PUBLIC_CLEARSPLIT_CONTRACT?.trim();
  if (!value || !/^0x[a-fA-F0-9]{40}$/.test(value)) return null;
  return value as `0x${string}`;
}

export function x402PayTo(): `0x${string}` {
  const value = process.env.NEXT_PUBLIC_X402_PAY_TO?.trim();
  if (value && /^0x[a-fA-F0-9]{40}$/.test(value)) return value as `0x${string}`;
  return DEMO_MERCHANT;
}

export function basescanTx(hash: string): string {
  return `${BASESCAN_SEPOLIA}/tx/${hash}`;
}

export function basescanAddress(address: string): string {
  return `${BASESCAN_SEPOLIA}/address/${address}`;
}
