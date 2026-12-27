import { createConfig, http } from "wagmi";
import { baseSepolia } from "wagmi/chains";
import { baseAccount } from "wagmi/connectors/baseAccount";
import { coinbaseWallet } from "wagmi/connectors/coinbaseWallet";
import { injected } from "wagmi/connectors/injected";
import { BASE_SEPOLIA_RPC } from "./chains";

export const wagmiConfig = createConfig({
  chains: [baseSepolia],
  connectors: [
    injected({ shimDisconnect: true }),
    coinbaseWallet({
      appName: "ClearSplit",
      preference: { options: "all" },
    }),
    baseAccount({
      appName: "ClearSplit",
    }),
  ],
  transports: {
    [baseSepolia.id]: http(BASE_SEPOLIA_RPC),
  },
  ssr: true,
});
