import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AstroLendClient,
  applyDeploymentManifest,
  executeManifest,
  getNetworkPreset,
  porHealthFor,
  type AstroLendNetworkConfig,
  type AstroLockAdapterOverview,
  type DeploymentManifest,
  type InvariantResult,
  type MarketOverview,
  type OracleAdapterOverview,
  type PoRSnapshot,
  type PositionView,
  type RegistryOverview,
  type StorageLenderView,
  type StoragePoolOverview,
  type SwapDeskOverview,
  type TTLBoardOverview,
  type TxManifest,
  type VaultOverview,
} from "@astrolend/sdk";
import { useAdena, type AdenaState } from "./useAdena";

export interface TxSummaryItem {
  label: string;
  value: string;
}

export interface TxHistoryItem {
  id: string;
  timestamp: number;
  title: string;
  hash: string;
  height?: string;
  summary: TxSummaryItem[];
}

export interface PendingTxRequest {
  title: string;
  summary: TxSummaryItem[];
  feedId?: string;
  loanFeedId?: string;
  build: (caller: string, packedObs: string) => TxManifest;
}

export interface ProtocolBalances {
  ugnot: bigint;
  ausd: bigint;
  weth: bigint;
  alAusd: bigint;
  salp: bigint;
  alp: bigint;
  allp: bigint;
}

export interface SolvencySnapshot {
  schema?: string;
  healthy: boolean;
  attestation_hex?: string;
  alerts?: string[];
}

export interface AppContextValue {
  net: AstroLendNetworkConfig;
  directRpcUrl: string;
  client: AstroLendClient;
  adena: AdenaState;
  liveOnChain: boolean;
  loading: boolean;
  lastSync: number;
  markets: MarketOverview[];
  vault: VaultOverview | null;
  registry: RegistryOverview | null;
  oracleAdapter: OracleAdapterOverview | null;
  por: PoRSnapshot | null;
  invariants: { core: InvariantResult; vault: InvariantResult; astroLock?: InvariantResult; storagePool?: InvariantResult };
  solvency: SolvencySnapshot | null;
  swapDesk: SwapDeskOverview | null;
  astroLockAdapter: AstroLockAdapterOverview | null;
  storagePool: StoragePoolOverview | null;
  ttlBoard: TTLBoardOverview | null;
  storageLender: StorageLenderView | null;
  routerActive: boolean;
  pricesUsd8: Record<string, bigint>;
  positions: Record<string, PositionView>;
  balances: ProtocolBalances;
  watchAddr: string | null;
  setWatchAddr: (addr: string | null) => Promise<void>;
  txHistory: TxHistoryItem[];
  pending: PendingTxRequest | null;
  lastTxHash: string | null;
  requestTx: (req: PendingTxRequest) => void;
  closeTx: () => void;
  confirmTx: (manifest: TxManifest) => Promise<{ hash?: string; height?: string }>;
  clearTxHistory: () => void;
  fetchAccountSnapshot: (address: string) => Promise<{ balances: ProtocolBalances; positions: Record<string, PositionView> }>;
  refresh: () => Promise<void>;
  bridgeHealthFor: (reserveId: string) => { healthy: boolean; reason: string };
}

const PREVIEW_MARKETS: MarketOverview[] = [
  {
    marketId: "preview_weth_ausd_8200",
    loanKind: 1,
    loanAsset: "ausd",
    loanTokenKey: "ausd",
    loanDecimals: 6,
    collKind: 1,
    collAsset: "weth",
    collTokenKey: "weth",
    collDecimals: 8,
    oracleId: "astro_oracle_v2",
    irmId: "adaptive_v1",
    collFeedId: "ETH/USD",
    loanFeedId: "AUSD/USD",
    collPorReserveId: "WETH_BRIDGE",
    loanPorReserveId: "",
    lltvBps: 8200,
    totalSupplyAssets: 120_000_000_000n,
    totalSupplyShares: 120_000_000_000n,
    totalBorrowAssets: 84_000_000_000n,
    totalBorrowShares: 84_000_000_000n,
    insuranceReserve: 1_450_000_000n,
    protocolFeeAssets: 4_820_000_000n,
    supplyCap: 500_000_000_000n,
    borrowCap: 450_000_000_000n,
    feeBps: 1000,
    borrowRatePerSecWad: 1_902_587_519n, // ~6.0% APR
    borrowPaused: false,
    supplyPaused: false,
    liquidationPaused: false,
    lastUpdate: Math.floor(Date.now() / 1000),
  },
  {
    marketId: "preview_gnot_ausd_7500",
    loanKind: 1,
    loanAsset: "ausd",
    loanTokenKey: "ausd",
    loanDecimals: 6,
    collKind: 0,
    collAsset: "ugnot",
    collTokenKey: "",
    collDecimals: 6,
    oracleId: "astro_oracle_v2",
    irmId: "adaptive_v1",
    collFeedId: "GNOT/USD",
    loanFeedId: "AUSD/USD",
    collPorReserveId: "",
    loanPorReserveId: "",
    lltvBps: 7500,
    totalSupplyAssets: 85_000_000_000n,
    totalSupplyShares: 85_000_000_000n,
    totalBorrowAssets: 55_250_000_000n,
    totalBorrowShares: 55_250_000_000n,
    insuranceReserve: 880_000_000n,
    protocolFeeAssets: 2_900_000_000n,
    supplyCap: 350_000_000_000n,
    borrowCap: 300_000_000_000n,
    feeBps: 1000,
    borrowRatePerSecWad: 1_585_489_599n, // ~5.0% APR
    borrowPaused: false,
    supplyPaused: false,
    liquidationPaused: false,
    lastUpdate: Math.floor(Date.now() / 1000),
  },
  {
    marketId: "preview_ausd_gnot_7500",
    loanKind: 0,
    loanAsset: "ugnot",
    loanTokenKey: "",
    loanDecimals: 6,
    collKind: 1,
    collAsset: "ausd",
    collTokenKey: "ausd",
    collDecimals: 6,
    oracleId: "astro_oracle_v2",
    irmId: "adaptive_v1",
    collFeedId: "AUSD/USD",
    loanFeedId: "GNOT/USD",
    collPorReserveId: "",
    loanPorReserveId: "",
    lltvBps: 7500,
    totalSupplyAssets: 45_000_000_000n,
    totalSupplyShares: 45_000_000_000n,
    totalBorrowAssets: 22_500_000_000n,
    totalBorrowShares: 22_500_000_000n,
    insuranceReserve: 340_000_000n,
    protocolFeeAssets: 1_120_000_000n,
    supplyCap: 200_000_000_000n,
    borrowCap: 180_000_000_000n,
    feeBps: 1000,
    borrowRatePerSecWad: 1_268_391_679n, // ~4.0% APR
    borrowPaused: false,
    supplyPaused: false,
    liquidationPaused: false,
    lastUpdate: Math.floor(Date.now() / 1000),
  },
];

const PREVIEW_VAULT: VaultOverview = {
  name: "AstroLend Prime aUSD",
  symbol: "alAUSD",
  vaultAddress: "g1astrolendprimevaultpreview",
  registryKey: "alAUSD",
  loanTokenKey: "ausd",
  paused: false,
  owner: "g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x",
  curator: "g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x",
  allocator: "g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x",
  guardian: "g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x",
  totalSupply: 150_000_000_000n,
  totalAssets: 153_750_000_000n,
  idleAssets: 15_750_000_000n,
  mgmtFeeBps: 50,
  perfFeeBps: 1000,
  timelockSec: 86_400,
  marketsCount: 2,
  supplyQueue: ["core_v1:preview_weth_ausd_8200", "core_v1:preview_gnot_ausd_7500"],
  withdrawQueue: ["core_v1:preview_weth_ausd_8200", "core_v1:preview_gnot_ausd_7500"],
  allocations: [
    {
      key: "core_v1:preview_weth_ausd_8200",
      coreId: "core_v1",
      marketId: "preview_weth_ausd_8200",
      capAssets: 250_000_000_000n,
      allocatedAssets: 88_000_000_000n,
      enabled: true,
    },
    {
      key: "core_v1:preview_gnot_ausd_7500",
      coreId: "core_v1",
      marketId: "preview_gnot_ausd_7500",
      capAssets: 150_000_000_000n,
      allocatedAssets: 50_000_000_000n,
      enabled: true,
    },
  ],
  pendingTimelock: { pending: false, value: 0n, validAt: 0 },
  pendingMgmtFee: { pending: false, value: 0n, validAt: 0 },
  pendingPerfFee: { pending: false, value: 0n, validAt: 0 },
  pendingCaps: [],
};

const AppCtx = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [baseNet, setBaseNet] = useState<AstroLendNetworkConfig>(() => getNetworkPreset("onyx"));
  const [manifestLoaded, setManifestLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/deployment-onyx.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((m: DeploymentManifest | null) => {
        if (active && m) {
          setBaseNet(applyDeploymentManifest(getNetworkPreset("onyx"), m));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setManifestLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const directRpcUrl = baseNet.rpcUrl;
  const net = useMemo<AstroLendNetworkConfig>(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return {
      ...baseNet,
      rpcUrl: origin ? `${origin}/api/onyx-rpc` : baseNet.rpcUrl,
      oraclePullUrl: origin ? `${origin}/api/pull` : baseNet.oraclePullUrl,
    };
  }, [baseNet]);

  const client = useMemo(() => new AstroLendClient({ network: net }), [net]);
  const adena = useAdena(net.chainId);

  const [liveOnChain, setLiveOnChain] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastSync, setLastSync] = useState(0);
  const [markets, setMarkets] = useState<MarketOverview[]>(PREVIEW_MARKETS);
  const [vault, setVault] = useState<VaultOverview | null>(PREVIEW_VAULT);
  const [registry, setRegistry] = useState<RegistryOverview | null>(null);
  const [oracleAdapter, setOracleAdapter] = useState<OracleAdapterOverview | null>(null);
  const [por, setPor] = useState<PoRSnapshot | null>(null);
  const [invariants, setInvariants] = useState<{
    core: InvariantResult;
    vault: InvariantResult;
    astroLock?: InvariantResult;
    storagePool?: InvariantResult;
  }>({
    core: { ok: true, error: "" },
    vault: { ok: true, error: "" },
    storagePool: { ok: true, error: "" },
  });
  const [solvency, setSolvency] = useState<SolvencySnapshot | null>(null);
  const [swapDesk, setSwapDesk] = useState<SwapDeskOverview | null>(null);
  const [astroLockAdapter, setAstroLockAdapter] = useState<AstroLockAdapterOverview | null>(null);
  const [storagePool, setStoragePool] = useState<StoragePoolOverview | null>(null);
  const [ttlBoard, setTtlBoard] = useState<TTLBoardOverview | null>(null);
  const [storageLender, setStorageLender] = useState<StorageLenderView | null>(null);
  const [routerActive, setRouterActive] = useState(false);
  const [pricesUsd8, setPricesUsd8] = useState<Record<string, bigint>>({
    "AUSD/USD": 100_000_000n,
    "ETH/USD": 320_000_000_000n,
    "GNOT/USD": 180_000_000n,
    "USDC/USD": 100_000_000n,
  });
  const [positions, setPositions] = useState<Record<string, PositionView>>({});
  const [balances, setBalances] = useState<ProtocolBalances>({
    ugnot: 0n,
    ausd: 0n,
    weth: 0n,
    alAusd: 0n,
    salp: 0n,
    alp: 0n,
    allp: 0n,
  });
  const [watchAddr, setWatchAddrState] = useState<string | null>(null);
  const [txHistory, setTxHistory] = useState<TxHistoryItem[]>([]);
  const [pending, setPending] = useState<PendingTxRequest | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);

  const historyStorageKey = adena.address
    ? `astrolend_tx_history_${net.chainId}_${adena.address}`
    : `astrolend_tx_history_${net.chainId}_anon`;

  useEffect(() => {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem(historyStorageKey) : null;
      if (raw) {
        const parsed = JSON.parse(raw) as TxHistoryItem[];
        if (Array.isArray(parsed)) {
          setTxHistory(parsed.slice(0, 25));
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    setTxHistory([]);
  }, [historyStorageKey]);

  const clearTxHistory = useCallback(() => {
    setTxHistory([]);
    try {
      if (typeof window !== "undefined") window.localStorage.removeItem(historyStorageKey);
    } catch {
      // ignore
    }
  }, [historyStorageKey]);

  const queryAccountSnapshot = useCallback(
    async (
      address: string,
      marketList: MarketOverview[]
    ): Promise<{ balances: ProtocolBalances; positions: Record<string, PositionView> }> => {
      const readLpSenior = async (): Promise<bigint> => {
        if (!net.realms.perpLpVault) return 0n;
        const raw = await client.qevalRaw(
          `${net.realms.perpLpVault}.SeniorBalanceOf(${JSON.stringify(address)})`
        );
        const m = raw.match(/\((-?\d+)\s+\w+\)/)?.[1];
        return m ? BigInt(m) : 0n;
      };
      const [ug, au, we, al, sa, ja, llp, ...posArr] = await Promise.all([
        client.getUgnotBalance(address).catch(() => 0n),
        client.getTokenBalance(net.realms.ausd, address).catch(() => 0n),
        net.realms.mockWeth
          ? client.getTokenBalance(net.realms.mockWeth, address).catch(() => 0n)
          : Promise.resolve(0n),
        client.getTokenBalance(net.realms.vaultV1, address).catch(() => 0n),
        readLpSenior().catch(() => 0n),
        net.realms.perpLpVault
          ? client.getTokenBalance(net.realms.perpLpVault, address).catch(() => 0n)
          : Promise.resolve(0n),
        client.getAstroLockBalance(address).catch(() => 0n),
        ...marketList.map((m) => client.getPosition(m.marketId, address).catch(() => null)),
      ]);
      const posMap: Record<string, PositionView> = {};
      for (const p of posArr) {
        if (p) posMap[p.marketId] = p;
      }
      return {
        balances: { ugnot: ug, ausd: au, weth: we, alAusd: al, salp: sa, alp: ja, allp: llp },
        positions: posMap,
      };
    },
    [client, net.realms.ausd, net.realms.mockWeth, net.realms.vaultV1, net.realms.perpLpVault]
  );

  const fetchAccountSnapshot = useCallback(
    async (address: string) => {
      const mkts = liveOnChain ? markets : await client.getMarkets().catch(() => markets);
      return queryAccountSnapshot(address, mkts);
    },
    [liveOnChain, markets, client, queryAccountSnapshot]
  );

  const setWatchAddr = useCallback(
    async (addr: string | null) => {
      const clean = addr ? addr.trim() : null;
      setWatchAddrState(clean);
      const target = clean || adena.address;
      if (!target) {
        setBalances({ ugnot: 0n, ausd: 0n, weth: 0n, alAusd: 0n, salp: 0n, alp: 0n, allp: 0n });
        setPositions({});
        setStorageLender(null);
        return;
      }
      const [snap, lenderView] = await Promise.all([
        fetchAccountSnapshot(target),
        client.getStorageLender(target).catch(() => null),
      ]);
      setBalances(snap.balances);
      setPositions(snap.positions);
      setStorageLender(lenderView);
    },
    [adena.address, client, fetchAccountSnapshot]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch live AstroOracle pull prices (independent of whether astrolend_v1 is live yet)
      try {
        const pullPrices = await client.oracle.fetchPricesUsd8({ maxAgeSec: 300 });
        setPricesUsd8((prev) => ({ ...prev, "AUSD/USD": 100_000_000n, ...pullPrices }));
      } catch {
        // retain fallback / previous pull prices
      }

      // Fetch PoR snapshot from live astrooracle/por_v2
      try {
        const porSnap = await client.getPoRSnapshot();
        setPor(porSnap);
      } catch {
        // ignore if RPC unreachable
      }

      // Query AstroLend realms
      const [mkts, vSnap, regSnap, oraSnap, inv] = await Promise.all([
        client.getMarkets(),
        client.getVault(),
        client.getRegistry(),
        client.getOracleAdapter(),
        client.checkInvariants(),
      ]);

      setLiveOnChain(true);
      setMarkets(mkts.length > 0 ? mkts : PREVIEW_MARKETS);
      setVault(vSnap);
      setRegistry(regSnap);
      setOracleAdapter(oraSnap);
      let nextInv: {
        core: InvariantResult;
        vault: InvariantResult;
        astroLock?: InvariantResult;
        storagePool?: InvariantResult;
      } = inv;
      if (net.realms.adpAstroLock) {
        try {
          const [lockSnap, lockInv] = await Promise.all([
            client.getAstroLockAdapter(),
            client.qevalJSON<InvariantResult>(`${net.realms.adpAstroLock}.CheckInvariantsJSON()`),
          ]);
          setAstroLockAdapter(lockSnap);
          if (lockSnap?.allpValid && lockSnap.allpNavUsd8 > 0n) {
            setPricesUsd8((prev) => ({ ...prev, "ALLP/USD": lockSnap.allpNavUsd8 }));
          }
          nextInv = { ...nextInv, astroLock: lockInv };
        } catch {
          setAstroLockAdapter(null);
        }
      }
      if (net.realms.storagePoolV1) {
        try {
          const [spSnap, spInv, bdSnap] = await Promise.all([
            client.getStoragePool(),
            client.getStoragePoolInvariant(),
            client.getTTLBoard().catch(() => null),
          ]);
          setStoragePool(spSnap);
          setTtlBoard(bdSnap);
          if (spInv) {
            nextInv = { ...nextInv, storagePool: spInv };
          }
        } catch {
          setStoragePool(null);
          setTtlBoard(null);
        }
      }
      setInvariants(nextInv);

      // Optional Wave 3 probes: Perp NAV adapter + 1-Click Router availability
      if (net.realms.adpPerpLp) {
        try {
          const perpRaw = await client.qevalJSON<{
            salp_nav_usd8?: unknown;
            alp_nav_usd8?: unknown;
          }>(`${net.realms.adpPerpLp}.ExportPerpAdapterJSON()`);
          const sNav = BigInt(String(perpRaw.salp_nav_usd8 ?? "0"));
          const aNav = BigInt(String(perpRaw.alp_nav_usd8 ?? "0"));
          setPricesUsd8((prev) => ({
            ...prev,
            ...(sNav > 0n ? { "SALP/USD": sNav } : {}),
            ...(aNav > 0n ? { "ALP/USD": aNav } : {}),
          }));
        } catch {
          // astrolend_v1 live without adp_perp_lp
        }
      }
      if (net.realms.routerV1) {
        try {
          await client.qevalJSON(`${net.realms.routerV1}.ExportRouterJSON()`);
          setRouterActive(true);
        } catch {
          setRouterActive(false);
        }
      }
      if (net.realms.swapDeskV1) {
        const deskSnap = await client.getSwapDesk().catch(() => null);
        setSwapDesk(deskSnap);
      }

      const targetAccount = watchAddr || adena.address;
      if (targetAccount) {
        const [acc, spLender] = await Promise.all([
          queryAccountSnapshot(targetAccount, mkts),
          client.getStorageLender(targetAccount).catch(() => null),
        ]);
        setBalances(acc.balances);
        setPositions(acc.positions);
        setStorageLender(spLender);
      } else {
        setStorageLender(null);
      }
    } catch {
      // Realm not yet deployed on Onyx-1 -> clean preview mode
      setLiveOnChain(false);
      setRouterActive(false);
      setSwapDesk(null);
      const targetAccount = watchAddr || adena.address;
      if (targetAccount) {
        const [ug, au, we] = await Promise.all([
          client.getUgnotBalance(targetAccount).catch(() => 0n),
          client.getTokenBalance(net.realms.ausd, targetAccount).catch(() => 0n),
          net.realms.mockWeth ? client.getTokenBalance(net.realms.mockWeth, targetAccount).catch(() => 0n) : Promise.resolve(0n),
        ]);
        setBalances({ ugnot: ug, ausd: au, weth: we, alAusd: 0n, salp: 0n, alp: 0n, allp: 0n });
      }
    } finally {
      try {
        const sRes = await fetch("/api/solvency/solvency");
        if (sRes.ok) {
          setSolvency((await sRes.json()) as SolvencySnapshot);
        }
      } catch {
        // optional off-chain solvency service
      }
      setLastSync(Date.now());
      setLoading(false);
    }
  }, [client, adena.address, watchAddr, net.realms.ausd, net.realms.mockWeth, net.realms.adpPerpLp, net.realms.adpAstroLock, net.realms.storagePoolV1, net.realms.routerV1, net.realms.swapDeskV1, queryAccountSnapshot]);

  useEffect(() => {
    if (!manifestLoaded) return;
    void refresh();
    const timer = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(timer);
  }, [manifestLoaded, refresh]);

  const confirmTx = useCallback(
    async (manifest: TxManifest) => {
      if (!adena.provider) throw new Error("Adena Wallet not detected");
      const reqSnap = pending;
      const res = await executeManifest(adena.provider, manifest, {
        expectedChainId: net.chainId,
        expectedCaller: adena.address || undefined,
      });
      if (res.hash) setLastTxHash(res.hash);
      if (reqSnap) {
        const entry: TxHistoryItem = {
          id: `${Date.now()}_${res.hash ?? Math.random().toString(36).slice(2, 8)}`,
          timestamp: Date.now(),
          title: reqSnap.title,
          hash: res.hash ?? "",
          height: res.height,
          summary: reqSnap.summary,
        };
        setTxHistory((prev) => {
          const next = [entry, ...prev].slice(0, 25);
          try {
            if (typeof window !== "undefined") {
              window.localStorage.setItem(historyStorageKey, JSON.stringify(next));
            }
          } catch {
            // ignore
          }
          return next;
        });
      }
      setPending(null);
      setTimeout(() => void refresh(), 2500);
      return res;
    },
    [adena.provider, adena.address, net.chainId, refresh, pending, historyStorageKey]
  );

  const bridgeHealthFor = useCallback(
    (reserveId: string) => {
      if (!reserveId) return { healthy: true, reason: "none" };
      if (!por) return { healthy: true, reason: "pending" };
      const st = porHealthFor(por, reserveId);
      return { healthy: st.healthy, reason: st.reason };
    },
    [por]
  );

  return (
    <AppCtx.Provider
      value={{
        net,
        directRpcUrl,
        client,
        adena,
        liveOnChain,
        loading,
        lastSync,
        markets,
        vault,
        registry,
        oracleAdapter,
        por,
        invariants,
        solvency,
        swapDesk,
        astroLockAdapter,
        storagePool,
        ttlBoard,
        storageLender,
        routerActive,
        pricesUsd8,
        positions,
        balances,
        watchAddr,
        setWatchAddr,
        txHistory,
        pending,
        lastTxHash,
        requestTx: (req) => setPending(req),
        closeTx: () => setPending(null),
        confirmTx,
        clearTxHistory,
        fetchAccountSnapshot,
        refresh,
        bridgeHealthFor,
      }}
    >
      {children}
    </AppCtx.Provider>
  );
}

export function useApp() {
  const v = useContext(AppCtx);
  if (!v) throw new Error("useApp must be used inside AppProvider");
  return v;
}
