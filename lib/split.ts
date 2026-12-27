import { BPS_DENOMINATOR } from "./chains";

export type SplitShare = {
  address: `0x${string}`;
  bps: number;
  amount: bigint;
};

/** Mirrors ClearSplitBase: later recipients receive floor(amount * bps / 10000); remainder goes to the first. */
export function previewSplit(
  amount: bigint,
  recipients: { address: `0x${string}`; bps: number }[],
): SplitShare[] {
  if (recipients.length === 0) return [];
  const shares: SplitShare[] = recipients.map((recipient) => ({
    address: recipient.address,
    bps: recipient.bps,
    amount: 0n,
  }));
  let allocated = 0n;
  for (let i = 1; i < recipients.length; i += 1) {
    const share = (amount * BigInt(recipients[i].bps)) / BigInt(BPS_DENOMINATOR);
    shares[i].amount = share;
    allocated += share;
  }
  shares[0].amount = amount - allocated;
  return shares;
}

export function bpsSum(recipients: { bps: number }[]): number {
  return recipients.reduce((sum, recipient) => sum + recipient.bps, 0);
}
