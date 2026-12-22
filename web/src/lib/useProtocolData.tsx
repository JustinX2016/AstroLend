import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AstroLendClient,
  applyDeploymentManifest,
  decodeAstroLockAdapter,
  decodeMarket,
  decodeOracleAdapter,
  decodeRegistry,
  decodeStGnotAdapter,
  decodeStorageGrants,
  decodeStoragePool,
  decodeStorageRegistry,
  decodeSwapDesk,
  decodeTTLBoard,
  decodeTTLShowcase,
  decodeVault,
  executeManifest,
  getNetworkPreset,
  parseJSONLossless,
  parsePoRExportJSON,
  porHealthFor,
  type AstroLendNetworkConfig,
  type AstroLockAdapterOverview,
  type DeploymentManifest,
  type InvariantResult,
  type MarketOverview,
  type NetworkId,
  type OracleAdapterOverview,
  type PoRSnapshot,
  type PositionView,
  type RegistryOverview,
  type StGnotAdapterOverview,
  type StorageGrantsOverview,
  type StorageLenderView,
  type StoragePoolOverview,
  type StorageRegistryOverview,
  type SwapDeskOverview,
  type TTLBoardOverview,
  type TTLShowcaseOverview,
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
  oracleVersion?: "v2" | "v3";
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
  stgnot: bigint;
}

export interface SolvencySnapshot {
  schema?: string;
  chain_id?: string;
  healthy: boolean;
  attestation_hex?: string;
  alerts?: string[];
  core_invariant?: InvariantResult;
  vault_invariant?: InvariantResult;
  swap_desk_invariant?: InvariantResult;
  astro_lock_invariant?: InvariantResult;
  storage_pool_invariant?: InvariantResult;
  storage_vault_invariant?: InvariantResult;
  stgnot_invariant?: InvariantResult;
  storage_grants_invariant?: InvariantResult;
}

export interface AppContextValue {
  networkId: NetworkId;
  setNetworkId: (id: NetworkId) => void;
  net: AstroLendNetworkConfig;
  directRpcUrl: string;
  client: AstroLendClient;
  adena: AdenaState;
  manifestError: string | null;
  liveOnChain: boolean;
  initialSyncDone: boolean;
  loading: boolean;
  lastSync: number;
  markets: MarketOverview[];
  vault: VaultOverview | null;
  registry: RegistryOverview | null;
  oracleAdapter: OracleAdapterOverview | null;
  por: PoRSnapshot | null;
  invariants: {
    core: InvariantResult;
    vault: InvariantResult;
    swapDesk?: InvariantResult;
    astroLock?: InvariantResult;
    storagePool?: InvariantResult;
    storageVault?: InvariantResult;
    stGnot?: InvariantResult;
    storageGrants?: InvariantResult;
  };
  solvency: SolvencySnapshot | null;
  degradedSubsystems: string[];
  swapDesk: SwapDeskOverview | null;
  astroLockAdapter: AstroLockAdapterOverview | null;
  storagePool: StoragePoolOverview | null;
  storageVault: StoragePoolOverview | null;
  stGnotAdapter: StGnotAdapterOverview | null;
  storageGrants: StorageGrantsOverview | null;
  storageRegistry: StorageRegistryOverview | null;
  ttlShowcase: TTLShowcaseOverview | null;
  ttlBoard: TTLBoardOverview | null;
  storageLender: StorageLenderView | null;
  storageVaultLender: StorageLenderView | null;
  stGnotPendingYield: bigint;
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
  owner: "g1astrolendgovernancepreview",
  curator: "g1astrolendgovernancepreview",
  allocator: "g1astrolendgovernancepreview",
  guardian: "g1astrolendgovernancepreview",
  totalSupply: 150_000_000_000_000n,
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

const NETWORK_STORAGE_KEY = "astrolend_network_v2";

function parseNetworkId(raw: string | null | undefined): NetworkId | null {
  const s = (raw ?? "").trim().toLowerCase();
  if (s === "mainnet" || s === "onyx" || s === "local") return s;
  return null;
}

function resolveInitialNetwork(): NetworkId {
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = parseNetworkId(params.get("net"));
    if (fromQuery) return fromQuery;
  }
  const fromEnv = parseNetworkId(
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_NETWORK
  );
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined") {
    try {
      const fromStorage = parseNetworkId(window.localStorage.getItem(NETWORK_STORAGE_KEY));
      if (fromStorage) return fromStorage;
    } catch {
      // ignore storage errors
    }
  }
  return "mainnet";
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [networkId, setNetworkIdState] = useState<NetworkId>(resolveInitialNetwork);
  const [baseNet, setBaseNet] = useState<AstroLendNetworkConfig>(() => getNetworkPreset(networkId));
  const [manifestLoaded, setManifestLoaded] = useState(false);
  const [manifestError, setManifestError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setManifestLoaded(false);
    const loadManifest = async () => {
      const preset = getNetworkPreset(networkId);
      const candidates =
        networkId === "onyx"
          ? ["/deployment-onyx.json"]
          : networkId === "mainnet"
            ? ["/deployment-mainnet.json", "/deployment.json"]
            : ["/deployment.json"];
      let lastError: string | null = null;
      try {
        for (const url of candidates) {
          const res = await fetch(url);
          if (!res.ok) {
            lastError = `Deployment manifest ${url} unavailable (HTTP ${res.status}).`;
            continue;
          }
          const m = (await res.json()) as DeploymentManifest;
          if (m.chainId && m.chainId !== preset.chainId) {
            lastError = `Manifest ${url} chainId "${m.chainId}" does not match network "${preset.chainId}".`;
            continue;
          }
          if (active) {
            setBaseNet(applyDeploymentManifest(preset, m));
            setManifestError(null);
          }
          return;
        }
        if (active) {
          setManifestError(
            lastError
              ? `${lastError} Using preset realm defaults.`
              : "Deployment manifest not loaded; using preset realm defaults."
          );
        }
      } catch (err) {
        if (active) {
          setManifestError(err instanceof Error ? err.message : "Failed to load deployment manifest.");
        }
      } finally {
        if (active) setManifestLoaded(true);
      }
    };
    void loadManifest();
    return () => {
      active = false;
    };
  }, [networkId]);

  const directRpcUrl = baseNet.rpcUrl;
  const net = useMemo<AstroLendNetworkConfig>(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    if (!origin) return baseNet;
    if (baseNet.id === "mainnet") {
      return {
        ...baseNet,
        rpcUrl: `${origin}/api/mainnet-rpc`,
        oraclePullUrl: `${origin}/api/mainnet-pull`,
      };
    }
    if (baseNet.id === "onyx") {
      return {
        ...baseNet,
        rpcUrl: `${origin}/api/onyx-rpc`,
        oraclePullUrl: `${origin}/api/pull`,
      };
    }
    return baseNet;
  }, [baseNet]);

  const client = useMemo(() => new AstroLendClient({ network: net }), [net]);
  const adena = useAdena(net.chainId);

  const [liveOnChain, setLiveOnChain] = useState(false);
  const [initialSyncDone, setInitialSyncDone] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastSync, setLastSync] = useState(0);
  const [markets, setMarkets] = useState<MarketOverview[]>([]);
  const [vault, setVault] = useState<VaultOverview | null>(null);
  const [registry, setRegistry] = useState<RegistryOverview | null>(null);
  const [oracleAdapter, setOracleAdapter] = useState<OracleAdapterOverview | null>(null);
  const [por, setPor] = useState<PoRSnapshot | null>(null);
  const [invariants, setInvariants] = useState<{
    core: InvariantResult;
    vault: InvariantResult;
    swapDesk?: InvariantResult;
    astroLock?: InvariantResult;
    storagePool?: InvariantResult;
    storageVault?: InvariantResult;
    stGnot?: InvariantResult;
    storageGrants?: InvariantResult;
  }>({
    core: { ok: true, error: "" },
    vault: { ok: true, error: "" },
    storagePool: { ok: true, error: "" },
  });
  const [solvency, setSolvency] = useState<SolvencySnapshot | null>(null);
  const [degradedSubsystems, setDegradedSubsystems] = useState<string[]>([]);
  const [swapDesk, setSwapDesk] = useState<SwapDeskOverview | null>(null);
  const [astroLockAdapter, setAstroLockAdapter] = useState<AstroLockAdapterOverview | null>(null);
  const [storagePool, setStoragePool] = useState<StoragePoolOverview | null>(null);
  const [storageVault, setStorageVault] = useState<StoragePoolOverview | null>(null);
  const [stGnotAdapter, setStGnotAdapter] = useState<StGnotAdapterOverview | null>(null);
  const [storageGrants, setStorageGrants] = useState<StorageGrantsOverview | null>(null);
  const [storageRegistry, setStorageRegistry] = useState<StorageRegistryOverview | null>(null);
  const [ttlShowcase, setTtlShowcase] = useState<TTLShowcaseOverview | null>(null);
  const [ttlBoard, setTtlBoard] = useState<TTLBoardOverview | null>(null);
  const [storageLender, setStorageLender] = useState<StorageLenderView | null>(null);
  const [storageVaultLender, setStorageVaultLender] = useState<StorageLenderView | null>(null);
  const [stGnotPendingYield, setStGnotPendingYield] = useState(0n);
  const [routerActive, setRouterActive] = useState(false);
  const [pricesUsd8, setPricesUsd8] = useState<Record<string, bigint>>({});
  const [positions, setPositions] = useState<Record<string, PositionView>>({});
  const [balances, setBalances] = useState<ProtocolBalances>({
    ugnot: 0n,
    ausd: 0n,
    weth: 0n,
    alAusd: 0n,
    salp: 0n,
    alp: 0n,
    allp: 0n,
    stgnot: 0n,
  });
  const [watchAddr, setWatchAddrState] = useState<string | null>(null);
  const [txHistory, setTxHistory] = useState<TxHistoryItem[]>([]);
  const [pending, setPending] = useState<PendingTxRequest | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const hasSyncedLiveRef = useRef(false);
  const syncEpochRef = useRef(0);
  const marketsRef = useRef<MarketOverview[]>([]);
  useEffect(() => {
    marketsRef.current = markets;
  }, [markets]);

  const setNetworkId = useCallback(
    (nextId: NetworkId) => {
      if (nextId === networkId) return;
      syncEpochRef.current += 1;
      inFlightRef.current = false;
      hasSyncedLiveRef.current = false;
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(NETWORK_STORAGE_KEY, nextId);
        } catch {
          // ignore storage errors
        }
        try {
          const url = new URL(window.location.href);
          if (url.searchParams.has("net")) {
            url.searchParams.set("net", nextId);
            window.history.replaceState(null, "", url.pathname + url.search + url.hash);
          }
        } catch {
          // ignore URL errors
        }
      }
      setManifestLoaded(false);
      setManifestError(null);
      setLiveOnChain(false);
      setInitialSyncDone(false);
      setLoading(true);
      marketsRef.current = [];
      setMarkets([]);
      setVault(null);
      setRegistry(null);
      setOracleAdapter(null);
      setPor(null);
      setSolvency(null);
      setSwapDesk(null);
      setAstroLockAdapter(null);
      setStoragePool(null);
      setStorageVault(null);
      setStGnotAdapter(null);
      setStorageGrants(null);
      setStorageRegistry(null);
      setTtlShowcase(null);
      setTtlBoard(null);
      setStorageLender(null);
      setStorageVaultLender(null);
      setStGnotPendingYield(0n);
      setDegradedSubsystems([]);
      setPricesUsd8({});
      setPositions({});
      setRouterActive(false);
      setBaseNet(getNetworkPreset(nextId));
      setNetworkIdState(nextId);
    },
    [networkId]
  );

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
      const [ug, au, we, al, sa, ja, llp, stg, ...posArr] = await Promise.all([
        client.getUgnotBalance(address).catch(() => 0n),
        client.getTokenBalance(net.realms.ausd, address).catch(() => 0n),
        net.realms.mockWeth
          ? client.getTokenBalance(net.realms.mockWeth, address).catch(() => 0n)
          : Promise.resolve(0n),
        client.getTokenBalance(client.vaultRealm, address).catch(() => 0n),
        readLpSenior().catch(() => 0n),
        net.realms.perpLpVault
          ? client.getTokenBalance(net.realms.perpLpVault, address).catch(() => 0n)
          : Promise.resolve(0n),
        client.getAstroLockBalance(address).catch(() => 0n),
        client.getStGnotBalance(address).catch(() => 0n),
        ...marketList.map((m) => client.getPosition(m.marketId, address).catch(() => null)),
      ]);
      const posMap: Record<string, PositionView> = {};
      for (const p of posArr) {
        if (p) posMap[p.marketId] = p;
      }
      return {
        balances: { ugnot: ug, ausd: au, weth: we, alAusd: al, salp: sa, alp: ja, allp: llp, stgnot: stg },
        positions: posMap,
      };
    },
    [client, net.realms.ausd, net.realms.mockWeth, net.realms.perpLpVault]
  );

  const fetchAccountSnapshot = useCallback(
    async (address: string) => {
      const mkts = liveOnChain ? markets : await client.getMarkets().catch(() => markets);
      return queryAccountSnapshot(address, mkts);
    },
    [liveOnChain, markets, client, queryAccountSnapshot]
  );

  const storagePoolRealm = net.realms.storagePool ?? net.realms.storagePoolV2 ?? net.realms.storagePoolV1;
  const routerRealm = client.routerRealm;

  const refreshAccount = useCallback(
    async (explicitTarget?: string | null, explicitMarkets?: MarketOverview[]) => {
      const targetAccount = explicitTarget !== undefined ? explicitTarget : (watchAddr || adena.address);
      if (!targetAccount) {
        setBalances({ ugnot: 0n, ausd: 0n, weth: 0n, alAusd: 0n, salp: 0n, alp: 0n, allp: 0n, stgnot: 0n });
        setPositions({});
        setStorageLender(null);
        setStorageVaultLender(null);
        setStGnotPendingYield(0n);
        return;
      }
      try {
        const mkts =
          explicitMarkets && explicitMarkets.length > 0 ? explicitMarkets : marketsRef.current;
        const [acc, spLender, svLender, stgPending] = await Promise.all([
          queryAccountSnapshot(targetAccount, mkts),
          client.getStorageLender(targetAccount).catch(() => null),
          client.getStorageVaultLender(targetAccount).catch(() => null),
          client.getStGnotPendingYield(targetAccount).catch(() => 0n),
        ]);
        setBalances(acc.balances);
        setPositions(acc.positions);
        setStorageLender(spLender);
        setStorageVaultLender(svLender);
        setStGnotPendingYield(stgPending);
      } catch {
        // preserve last-known-good account state
      }
    },
    [watchAddr, adena.address, client, queryAccountSnapshot]
  );

  const setWatchAddr = useCallback(
    async (addr: string | null) => {
      const clean = addr ? addr.trim() : null;
      setWatchAddrState(clean);
      await refreshAccount(clean || adena.address || null);
    },
    [adena.address, refreshAccount]
  );

  const refresh = useCallback(async () => {
    if (inFlightRef.current) return;
    const epoch = syncEpochRef.current;
    inFlightRef.current = true;
    setLoading(true);
    try {
      let syncedViaIndexer = false;
      let lastIdxHasSwapDesk = false;
      let lastIdxRouterActive: boolean | undefined = undefined;
      let nextMarkets: MarketOverview[] = marketsRef.current;

      let solvSnap: SolvencySnapshot | null = null;

      // Primary path: single HTTP overview call to Go indexer + solvency monitor (only when matching active chain)
      try {
        const [idxRes, solvRes] = await Promise.all([
          fetch("/api/indexer/v1/overview", { signal: AbortSignal.timeout(6000) }),
          fetch("/api/solvency/solvency", { signal: AbortSignal.timeout(6000) }).catch(() => null),
        ]);
        if (syncEpochRef.current !== epoch) return;
        if (solvRes?.ok) {
          const solvRaw = await solvRes.text();
          const parsedSolv = parseJSONLossless<SolvencySnapshot>(solvRaw);
          if (!parsedSolv.chain_id || parsedSolv.chain_id === net.chainId) {
            solvSnap = parsedSolv;
            setSolvency(solvSnap);
          }
        }
        if (idxRes.ok) {
          const rawText = await idxRes.text();
          const idx = parseJSONLossless<Record<string, unknown>>(rawText);
          const idxChain = String(idx.chain_id ?? "");
          const rawMarkets = Array.isArray(idx.markets) ? idx.markets : [];
          if (idxChain === net.chainId && rawMarkets.length > 0) {
            nextMarkets = rawMarkets.map((m) => decodeMarket(m as Record<string, unknown>));
            marketsRef.current = nextMarkets;
            setMarkets(nextMarkets);
            setLiveOnChain(true);
            hasSyncedLiveRef.current = true;
            syncedViaIndexer = true;

            setDegradedSubsystems(
              Array.isArray(idx.degraded_subsystems)
                ? idx.degraded_subsystems.map((s) => String(s))
                : []
            );

            if (idx.vault && typeof idx.vault === "object") {
              setVault(decodeVault(idx.vault as Record<string, unknown>));
            }
            if (idx.registry && typeof idx.registry === "object") {
              setRegistry(decodeRegistry(idx.registry as Record<string, unknown>));
            }
            if (idx.oracle_adapter && typeof idx.oracle_adapter === "object") {
              setOracleAdapter(decodeOracleAdapter(idx.oracle_adapter as Record<string, unknown>));
            }
            if (idx.swap_desk && typeof idx.swap_desk === "object") {
              setSwapDesk(decodeSwapDesk(idx.swap_desk as Record<string, unknown>));
              lastIdxHasSwapDesk = true;
            }
            if (typeof idx.router_active === "boolean") {
              setRouterActive(idx.router_active);
              lastIdxRouterActive = idx.router_active;
            }
            if (idx.astro_lock && typeof idx.astro_lock === "object") {
              const lockSnap = decodeAstroLockAdapter(idx.astro_lock as Record<string, unknown>);
              setAstroLockAdapter(lockSnap);
              if (lockSnap.allpValid && lockSnap.allpNavUsd8 > 0n) {
                setPricesUsd8((prev) => ({ ...prev, "ALLP/USD": lockSnap.allpNavUsd8 }));
              }
            }
            if (idx.storage_pool && typeof idx.storage_pool === "object") {
              setStoragePool(decodeStoragePool(idx.storage_pool as Record<string, unknown>));
            }
            if (idx.storage_vault && typeof idx.storage_vault === "object") {
              setStorageVault(decodeStoragePool(idx.storage_vault as Record<string, unknown>));
            }
            if (idx.stgnot_adapter && typeof idx.stgnot_adapter === "object") {
              const stgSnap = decodeStGnotAdapter(idx.stgnot_adapter as Record<string, unknown>);
              setStGnotAdapter(stgSnap);
              if (stgSnap.discountedNavUsd8 > 0n) {
                setPricesUsd8((prev) => ({ ...prev, "STGNOT/USD": stgSnap.discountedNavUsd8 }));
              }
            }
            if (idx.storage_grants && typeof idx.storage_grants === "object") {
              setStorageGrants(decodeStorageGrants(idx.storage_grants as Record<string, unknown>));
            }
            if (idx.storage_registry && typeof idx.storage_registry === "object") {
              setStorageRegistry(decodeStorageRegistry(idx.storage_registry as Record<string, unknown>));
            }
            if (idx.ttl_showcase && typeof idx.ttl_showcase === "object") {
              setTtlShowcase(decodeTTLShowcase(idx.ttl_showcase as Record<string, unknown>));
            }
            if (idx.ttl_board && typeof idx.ttl_board === "object") {
              setTtlBoard(decodeTTLBoard(idx.ttl_board as Record<string, unknown>));
            }
            if (idx.por && typeof idx.por === "object") {
              try {
                setPor(parsePoRExportJSON(JSON.stringify(idx.por)));
              } catch {
                // optional
              }
            }

            // Hydrate price map from indexer prices + indexed market marks
            const priceUpdates: Record<string, bigint> = { "AUSD/USD": 100_000_000n };
            if (idx.prices && typeof idx.prices === "object") {
              for (const [k, v] of Object.entries(idx.prices as Record<string, Record<string, unknown>>)) {
                const px = BigInt(String(v?.median_price ?? "0"));
                if (px > 0n) priceUpdates[k.toUpperCase()] = px;
              }
            }
            for (const rm of rawMarkets as Array<Record<string, unknown>>) {
              const cf = String(rm.coll_feed_id ?? "").toUpperCase();
              const lf = String(rm.loan_feed_id ?? "").toUpperCase();
              const cp = BigInt(String(rm.coll_price_usd8 ?? "0"));
              const lp = BigInt(String(rm.loan_price_usd8 ?? "0"));
              if (cf && cp > 0n) priceUpdates[cf] = cp;
              if (lf && lp > 0n) priceUpdates[lf] = lp;
            }
            setPricesUsd8((prev) => ({ ...prev, ...priceUpdates }));

            const cInv = idx.core_invariant as InvariantResult | undefined;
            const vInv = idx.vault_invariant as InvariantResult | undefined;
            const spInv = idx.storage_pool_invariant as InvariantResult | undefined;
            const svInv = idx.storage_vault_invariant as InvariantResult | undefined;
            const stgInv = idx.stgnot_invariant as InvariantResult | undefined;
            const grInv = idx.storage_grants_invariant as InvariantResult | undefined;
            const sdInv = solvSnap?.swap_desk_invariant;
            const alInv = solvSnap?.astro_lock_invariant;
            setInvariants((prev) => ({
              core: cInv ?? solvSnap?.core_invariant ?? prev.core,
              vault: vInv ?? solvSnap?.vault_invariant ?? prev.vault,
              ...(sdInv ? { swapDesk: sdInv } : prev.swapDesk ? { swapDesk: prev.swapDesk } : {}),
              ...(alInv ? { astroLock: alInv } : prev.astroLock ? { astroLock: prev.astroLock } : {}),
              ...(spInv
                ? { storagePool: spInv }
                : solvSnap?.storage_pool_invariant
                ? { storagePool: solvSnap.storage_pool_invariant }
                : prev.storagePool
                ? { storagePool: prev.storagePool }
                : {}),
              ...(svInv ? { storageVault: svInv } : solvSnap?.storage_vault_invariant ? { storageVault: solvSnap.storage_vault_invariant } : prev.storageVault ? { storageVault: prev.storageVault } : {}),
              ...(stgInv ? { stGnot: stgInv } : solvSnap?.stgnot_invariant ? { stGnot: solvSnap.stgnot_invariant } : prev.stGnot ? { stGnot: prev.stGnot } : {}),
              ...(grInv ? { storageGrants: grInv } : solvSnap?.storage_grants_invariant ? { storageGrants: solvSnap.storage_grants_invariant } : prev.storageGrants ? { storageGrants: prev.storageGrants } : {}),
            }));
          }
        }
      } catch {
        // Fall through to direct RPC if indexer unavailable
      }

      if (syncedViaIndexer) {
        if (syncEpochRef.current !== epoch) return;
        const hasIndexedRouter = typeof lastIdxRouterActive === "boolean";
        const hasIndexedDesk = lastIdxHasSwapDesk;
        if (!hasIndexedRouter && routerRealm) {
          client
            .qevalJSON(`${routerRealm}.ExportRouterJSON()`)
            .then(() => {
              if (syncEpochRef.current === epoch) setRouterActive(true);
            })
            .catch(() => {});
        }
        if (!hasIndexedDesk && client.swapDeskRealm) {
          client
            .getSwapDesk()
            .then((deskSnap) => {
              if (deskSnap && syncEpochRef.current === epoch) setSwapDesk(deskSnap);
            })
            .catch(() => {});
        }
        await refreshAccount(undefined, nextMarkets);
        return;
      }

      // Secondary fallback: direct RPC queries (e.g. local gnodev or when UI toggles to another network)
      try {
        const pullPrices = await client.oracle.fetchPricesUsd8({ maxAgeSec: 300, version: net.oracleVersion });
        if (syncEpochRef.current !== epoch) return;
        setPricesUsd8((prev) => ({ ...prev, "AUSD/USD": 100_000_000n, ...pullPrices }));
      } catch {
        // retain previous pull prices
      }
      try {
        const porSnap = await client.getPoRSnapshot();
        if (syncEpochRef.current !== epoch) return;
        setPor(porSnap);
      } catch {
        // preserve previous PoR
      }

      const [mkts, vSnap, regSnap, oraSnap, inv] = await Promise.all([
        client.getMarkets(),
        client.getVault(),
        client.getRegistry(),
        client.getOracleAdapter(),
        client.checkInvariants(),
      ]);
      if (syncEpochRef.current !== epoch) return;

      hasSyncedLiveRef.current = true;
      setLiveOnChain(true);
      nextMarkets = mkts;
      marketsRef.current = nextMarkets;
      setMarkets(nextMarkets);
      setVault(vSnap);
      setRegistry(regSnap);
      setOracleAdapter(oraSnap);

      let nextInv: {
        core: InvariantResult;
        vault: InvariantResult;
        swapDesk?: InvariantResult;
        astroLock?: InvariantResult;
        storagePool?: InvariantResult;
        storageVault?: InvariantResult;
        stGnot?: InvariantResult;
        storageGrants?: InvariantResult;
      } = inv;
      if (client.swapDeskRealm) {
        try {
          const sdInv = await client.qevalJSON<InvariantResult>(
            `${client.swapDeskRealm}.CheckInvariantsJSON()`
          );
          nextInv = { ...nextInv, swapDesk: sdInv };
        } catch {
          // ignore
        }
      }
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
          // preserve previous lock state
        }
      }
      if (storagePoolRealm) {
        try {
          const [spSnap, spInv, bdSnap] = await Promise.all([
            client.getStoragePool(),
            client.getStoragePoolInvariant(),
            client.getTTLBoard().catch(() => null),
          ]);
          if (spSnap) setStoragePool(spSnap);
          if (bdSnap) setTtlBoard(bdSnap);
          if (spInv) nextInv = { ...nextInv, storagePool: spInv };
        } catch {
          // preserve previous pool state
        }
      }
      if (client.storageVaultRealm) {
        try {
          const [svSnap, svInv, stgSnap, grSnap, sRegSnap, showSnap] = await Promise.all([
            client.getStorageVault(),
            client.getStorageVaultInvariant(),
            client.getStGnotAdapter().catch(() => null),
            client.getStorageGrants().catch(() => null),
            client.getStorageRegistry().catch(() => null),
            client.getTTLShowcase().catch(() => null),
          ]);
          if (svSnap) setStorageVault(svSnap);
          if (svInv) nextInv = { ...nextInv, storageVault: svInv };
          if (stgSnap) {
            setStGnotAdapter(stgSnap);
            if (stgSnap.discountedNavUsd8 > 0n) {
              setPricesUsd8((prev) => ({ ...prev, "STGNOT/USD": stgSnap.discountedNavUsd8 }));
            }
          }
          if (grSnap) setStorageGrants(grSnap);
          if (sRegSnap) setStorageRegistry(sRegSnap);
          if (showSnap) setTtlShowcase(showSnap);
          if (client.stGnotAdapterRealm) {
            const stgInv = await client.qevalJSON<InvariantResult>(`${client.stGnotAdapterRealm}.CheckInvariantsJSON()`).catch(() => null);
            if (stgInv) nextInv = { ...nextInv, stGnot: stgInv };
          }
          if (client.storageGrantsRealm) {
            const grInv = await client.qevalJSON<InvariantResult>(`${client.storageGrantsRealm}.CheckInvariantsJSON()`).catch(() => null);
            if (grInv) nextInv = { ...nextInv, storageGrants: grInv };
          }
        } catch {
          // preserve previous storage suite state
        }
      }
      setInvariants(nextInv);

      if (net.realms.adpPerpLp) {
        try {
          const perpRaw = await client.qevalJSON<{ salp_nav_usd8?: unknown; alp_nav_usd8?: unknown }>(
            `${net.realms.adpPerpLp}.ExportPerpAdapterJSON()`
          );
          const sNav = BigInt(String(perpRaw.salp_nav_usd8 ?? "0"));
          const aNav = BigInt(String(perpRaw.alp_nav_usd8 ?? "0"));
          setPricesUsd8((prev) => ({
            ...prev,
            ...(sNav > 0n ? { "SALP/USD": sNav } : {}),
            ...(aNav > 0n ? { "ALP/USD": aNav } : {}),
          }));
        } catch {
          // ignore
        }
      }
      if (routerRealm) {
        try {
          await client.qevalJSON(`${routerRealm}.ExportRouterJSON()`);
          setRouterActive(true);
        } catch {
          setRouterActive(false);
        }
      }
      if (client.swapDeskRealm) {
        const deskSnap = await client.getSwapDesk().catch(() => null);
        if (deskSnap) setSwapDesk(deskSnap);
      }

      await refreshAccount(undefined, nextMarkets);
    } catch {
      if (syncEpochRef.current !== epoch) return;
      // Only fall back to preview mode if initial sync has NEVER succeeded
      if (!hasSyncedLiveRef.current) {
        setMarkets(PREVIEW_MARKETS);
        setVault(PREVIEW_VAULT);
        setLiveOnChain(false);
        setRouterActive(false);
      }
    } finally {
      if (syncEpochRef.current === epoch) {
        inFlightRef.current = false;
        setLastSync(Date.now());
        setInitialSyncDone(true);
        setLoading(false);
      }
    }
  }, [
    client,
    net.chainId,
    net.realms.adpPerpLp,
    net.realms.adpAstroLock,
    storagePoolRealm,
    routerRealm,
    refreshAccount,
  ]);

  useEffect(() => {
    if (!manifestLoaded) return;
    void refresh();
    const timer = setInterval(() => void refresh(), 25_000);
    return () => clearInterval(timer);
  }, [manifestLoaded, refresh]);

  useEffect(() => {
    if (!manifestLoaded) return;
    void refreshAccount();
  }, [manifestLoaded, adena.address, watchAddr, markets.length, refreshAccount]);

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
      if (!por) return { healthy: false, reason: "unavailable" };
      const st = porHealthFor(por, reserveId);
      return { healthy: st.healthy, reason: st.reason };
    },
    [por]
  );

  return (
    <AppCtx.Provider
      value={{
        networkId,
        setNetworkId,
        net,
        directRpcUrl,
        client,
        adena,
        manifestError,
        liveOnChain,
        initialSyncDone,
        loading,
        lastSync,
        markets,
        vault,
        registry,
        oracleAdapter,
        por,
        invariants,
        solvency,
        degradedSubsystems,
        swapDesk,
        astroLockAdapter,
        storagePool,
        storageVault,
        stGnotAdapter,
        storageGrants,
        storageRegistry,
        ttlShowcase,
        ttlBoard,
        storageLender,
        storageVaultLender,
        stGnotPendingYield,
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
