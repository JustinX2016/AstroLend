import { useCallback, useEffect, useState } from "react";
import type { AdenaProvider } from "@astrolend/sdk";

declare global {
  interface Window {
    adena?: AdenaProvider;
  }
}

export interface AdenaState {
  installed: boolean;
  connected: boolean;
  address: string;
  chainId: string;
  connecting: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  switchNetwork: (chainId: string) => Promise<void>;
  provider: AdenaProvider | undefined;
}

type AdenaWithEvents = AdenaProvider & {
  On?: (event: string, listener: () => void) => void;
  Off?: (event: string, listener: () => void) => void;
};

export function useAdena(targetChainId: string): AdenaState {
  const [installed, setInstalled] = useState(false);
  const [address, setAddress] = useState("");
  const [chainId, setChainId] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncAccount = useCallback(async () => {
    const p = window.adena;
    if (!p) return;
    setInstalled(true);
    try {
      const acc = await p.GetAccount();
      if (acc.status === "success" && acc.data?.address) {
        setAddress(acc.data.address);
        setChainId(acc.data.chainId ?? "");
      }
    } catch {
      // Wallet locked or not yet established
    }
  }, []);

  useEffect(() => {
    let attachedProvider: AdenaWithEvents | undefined;
    const onWalletChange = () => {
      void syncAccount();
    };
    const attachEvents = (p: AdenaProvider) => {
      const evProvider = p as AdenaWithEvents;
      if (attachedProvider === evProvider) return;
      if (attachedProvider?.Off) {
        attachedProvider.Off("changedAccount", onWalletChange);
        attachedProvider.Off("changedNetwork", onWalletChange);
      }
      attachedProvider = evProvider;
      evProvider.On?.("changedAccount", onWalletChange);
      evProvider.On?.("changedNetwork", onWalletChange);
    };
    const check = () => {
      if (window.adena) {
        setInstalled(true);
        attachEvents(window.adena);
        void syncAccount();
      }
    };
    check();
    const t = setTimeout(check, 600);
    return () => {
      clearTimeout(t);
      if (attachedProvider?.Off) {
        attachedProvider.Off("changedAccount", onWalletChange);
        attachedProvider.Off("changedNetwork", onWalletChange);
      }
    };
  }, [syncAccount]);

  const connect = useCallback(async () => {
    const p = window.adena;
    if (!p) {
      window.open("https://adena.app", "_blank", "noopener,noreferrer");
      throw new Error("Adena extension not detected. Install Adena Wallet to sign transactions.");
    }
    setConnecting(true);
    setError(null);
    try {
      const est = await p.AddEstablish("AstroLend");
      const msg = (est.message || "").toLowerCase();
      if (est.status !== "success" && !msg.includes("already") && !msg.includes("connected")) {
        throw new Error(est.message || "Connection rejected");
      }
      const acc = await p.GetAccount();
      if (!acc.data?.address) {
        throw new Error(acc.message || "Unable to read Adena account");
      }
      setAddress(acc.data.address);
      setChainId(acc.data.chainId ?? "");
    } catch (e) {
      const m = (e as Error).message;
      setError(m);
      throw e;
    } finally {
      setConnecting(false);
    }
  }, [targetChainId]);

  const disconnect = useCallback(() => {
    setAddress("");
    setChainId("");
    setError(null);
  }, []);

  const switchNetwork = useCallback(async (cid: string) => {
    const p = window.adena;
    if (!p?.SwitchNetwork) return;
    await p.SwitchNetwork(cid);
    await syncAccount();
  }, [syncAccount]);

  return {
    installed,
    connected: Boolean(address),
    address,
    chainId,
    connecting,
    error,
    connect,
    disconnect,
    switchNetwork,
    provider: typeof window !== "undefined" ? window.adena : undefined,
  };
}
