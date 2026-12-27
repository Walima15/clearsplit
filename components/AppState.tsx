"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAccount } from "wagmi";
import {
  BASE_SEPOLIA_CHAIN_ID,
  contractAddress,
  isSupportedChainId,
  type SupportedChainId,
} from "@/lib/chains";

type AppStateValue = {
  chainId: SupportedChainId;
  setChainId: (chainId: SupportedChainId) => void;
  previewMode: boolean;
  setPreviewMode: (value: boolean) => void;
  liveContract: `0x${string}` | null;
};

const AppStateContext = createContext<AppStateValue | null>(null);
const NETWORK_KEY = "clearsplit.network";
const PREVIEW_KEY = "clearsplit.preview";

export function AppStateProvider({ children }: { children: ReactNode }) {
  const { isConnected, chainId: walletChainId } = useAccount();
  const [chainId, setChainIdState] = useState<SupportedChainId>(BASE_SEPOLIA_CHAIN_ID);
  const [previewMode, setPreviewModeState] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const storedNetwork = Number(window.localStorage.getItem(NETWORK_KEY));
    if (isSupportedChainId(storedNetwork)) setChainIdState(storedNetwork);
    const storedPreview = window.localStorage.getItem(PREVIEW_KEY);
    if (storedPreview === "0" || storedPreview === "1") {
      setPreviewModeState(storedPreview === "1");
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (walletChainId && isSupportedChainId(walletChainId)) {
      setChainIdState(walletChainId);
      window.localStorage.setItem(NETWORK_KEY, String(walletChainId));
    }
  }, [ready, walletChainId]);

  useEffect(() => {
    if (!ready) return;
    if (!isConnected) setPreviewModeState(true);
  }, [isConnected, ready]);

  const value = useMemo<AppStateValue>(
    () => ({
      chainId,
      setChainId: (next) => {
        setChainIdState(next);
        window.localStorage.setItem(NETWORK_KEY, String(next));
      },
      previewMode,
      setPreviewMode: (next) => {
        setPreviewModeState(next);
        window.localStorage.setItem(PREVIEW_KEY, next ? "1" : "0");
      },
      liveContract: contractAddress(chainId),
    }),
    [chainId, previewMode],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateValue {
  const value = useContext(AppStateContext);
  if (!value) throw new Error("useAppState must be used within AppStateProvider");
  return value;
}
