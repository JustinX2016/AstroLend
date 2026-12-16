import {
  derivePkgAddress,
  encodeBase64,
  decodeBase64,
  isGnoAddress,
  parseJSONLossless,
  qevalError,
  qevalString,
  toBig,
  toBool,
  toNum,
  toStr,
  utf8Encode,
} from "./encoding.js";
import { getNetworkPreset } from "./networks.js";
import { AstroOracleFetcher, packObsPair, parsePoRExportJSON, type FetchLike } from "./oracle.js";
import { MAX_UINT64 } from "./math.js";
import type {
  AdenaMessage,
  AdenaProvider,
  Amount,
  AstroLendNetworkConfig,
  AstroLockAdapterOverview,
  AssetKind,
  BorrowPositionRow,
  InvariantResult,
  MarketOverview,
  NetworkId,
  OracleAdapterOverview,
  PoRSnapshot,
  PositionView,
  PullOptions,
  RegistryOverview,
  StorageLenderView,
  StoragePoolOverview,
  SwapDeskOverview,
  TTLBoardOverview,
  TxManifest,
  VaultOverview,
} from "./types.js";

type JsonObj = Record<string, unknown>;

const SAFE_ARG_RE = /^[0-9A-Za-z,;|:._\/+=\-]*$/;
const SAFE_ID_RE = /^[A-Za-z0-9_\-./]{1,64}$/;
const SAFE_PKG_RE = /^gno\.land\/[pr](\/[A-Za-z0-9_.\-]+)+$/;
const SAFE_FUNC_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const BIDI_CTRL_RE = /[\x00-\x1f\x7f-\x9f\u200e-\u200f\u202a-\u202e\u2066-\u2069]/;

/** Onyx-calibrated gas presets (measured on astrolend_v3 onyx-1 with on-chain Ed25519 oracle proofs). */
export const GAS_PRESETS = {
  supply: 45_000_000,
  withdraw: 45_000_000,
  supplyCollateral: 45_000_000,
  withdrawCollateral: 210_000_000,
  borrow: 220_000_000,
  repay: 45_000_000,
  liquidate: 240_000_000,
  accrueInterest: 45_000_000,
  vaultDeposit: 90_000_000,
  vaultWithdraw: 90_000_000,
  faucet: 15_000_000,
  pledgeLock: 280_000_000,
  unpledgeLock: 90_000_000,
  reclaimLock: 90_000_000,
  buyoutLock: 240_000_000,
  redeemBuyout: 90_000_000,
  harvestRepay: 240_000_000,
  leverageLong: 450_000_000,
  deleverage: 450_000_000,
  storageDeposit: 60_000_000,
  storageWithdraw: 65_000_000,
  storageClaimYield: 55_000_000,
  storageOpenLease: 160_000_000,
  storageTopUp: 65_000_000,
  storageRepay: 60_000_000,
  storageSweep: 180_000_000,
  postEphemeral: 60_000_000,
} as const;

export function toU64(value: Amount, name: string): bigint {
  let v: bigint;
  if (typeof value === "bigint") v = value;
  else if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new RangeError(`${name} must be a safe integer`);
    v = BigInt(value);
  } else {
    const s = value.trim();
    if (!/^\d+$/.test(s)) throw new RangeError(`${name} must be a non-negative integer string`);
    v = BigInt(s);
  }
  if (v < 0n || v > MAX_UINT64) throw new RangeError(`${name} out of uint64 range`);
  return v;
}

function assertSafeId(value: string, name: string): string {
  const v = value.trim();
  if (!SAFE_ID_RE.test(v)) throw new Error(`invalid ${name}: "${value}"`);
  return v;
}

function assertCleanText(value: string, name: string, maxBytes: number, allowEmpty = false): string {
  const v = value.replace(/[\u200e-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim();
  if (!allowEmpty && v.length === 0) throw new Error(`${name} is required`);
  if (utf8Encode(v).length > maxBytes) throw new Error(`${name} exceeds ${maxBytes} UTF-8 bytes`);
  if (BIDI_CTRL_RE.test(v)) throw new Error(`invalid control characters in ${name}`);
  return v;
}

function assertPkgPath(pkgPath: string, name = "pkgPath", allowEmpty = false): string {
  const p = pkgPath.trim();
  if (allowEmpty && p === "") return "";
  if (!SAFE_PKG_RE.test(p)) throw new Error(`invalid ${name}: "${pkgPath}"`);
  return p;
}

function assertPackedObs(value: string | undefined, name = "packedObs"): string {
  const v = (value ?? "").trim();
  if (!SAFE_ARG_RE.test(v)) throw new Error(`invalid ${name}: unexpected characters`);
  return v;
}

function assertAddress(addr: string, name: string): string {
  const a = addr.trim();
  if (!isGnoAddress(a)) throw new Error(`invalid ${name} address: "${addr}"`);
  return a;
}

function quoteGno(v: string): string {
  return JSON.stringify(v);
}

// ---------------- Decoders ----------------

export function decodeMarket(o: JsonObj): MarketOverview {
  return {
    marketId: toStr(o.market_id),
    loanKind: toNum(o.loan_kind) as AssetKind,
    loanAsset: toStr(o.loan_asset),
    loanTokenKey: toStr(o.loan_token_key),
    loanDecimals: toNum(o.loan_decimals),
    collKind: toNum(o.coll_kind) as AssetKind,
    collAsset: toStr(o.coll_asset),
    collTokenKey: toStr(o.coll_token_key),
    collDecimals: toNum(o.coll_decimals),
    oracleId: toStr(o.oracle_id),
    irmId: toStr(o.irm_id),
    collFeedId: toStr(o.coll_feed_id),
    loanFeedId: toStr(o.loan_feed_id),
    collPorReserveId: toStr(o.coll_por_reserve_id),
    loanPorReserveId: toStr(o.loan_por_reserve_id),
    lltvBps: toNum(o.lltv_bps),
    totalSupplyAssets: toBig(o.total_supply_assets),
    totalSupplyShares: toBig(o.total_supply_shares),
    totalBorrowAssets: toBig(o.total_borrow_assets),
    totalBorrowShares: toBig(o.total_borrow_shares),
    insuranceReserve: toBig(o.insurance_reserve),
    protocolFeeAssets: toBig(o.protocol_fee_assets),
    supplyCap: toBig(o.supply_cap),
    borrowCap: toBig(o.borrow_cap),
    feeBps: toNum(o.fee_bps),
    borrowRatePerSecWad: toBig(o.borrow_rate_per_sec_wad),
    borrowPaused: toBool(o.borrow_paused),
    supplyPaused: toBool(o.supply_paused),
    liquidationPaused: toBool(o.liquidation_paused),
    lastUpdate: toNum(o.last_update),
  };
}

export function decodePosition(o: JsonObj): PositionView {
  return {
    marketId: toStr(o.market_id),
    user: toStr(o.user),
    supplyShares: toBig(o.supply_shares),
    borrowShares: toBig(o.borrow_shares),
    collateral: toBig(o.collateral),
  };
}

export function decodeVault(o: JsonObj): VaultOverview {
  const pendU64 = (raw: unknown) => {
    const p = (raw ?? {}) as JsonObj;
    return { pending: toBool(p.pending), value: toBig(p.value), validAt: toNum(p.valid_at) };
  };
  const allocs = Array.isArray(o.allocations) ? o.allocations : [];
  const pCaps = Array.isArray(o.pending_caps) ? o.pending_caps : [];
  return {
    name: toStr(o.name),
    symbol: toStr(o.symbol),
    vaultAddress: toStr(o.vault_address),
    registryKey: toStr(o.registry_key),
    loanTokenKey: toStr(o.loan_token_key),
    paused: toBool(o.paused),
    owner: toStr(o.owner),
    curator: toStr(o.curator),
    allocator: toStr(o.allocator),
    guardian: toStr(o.guardian),
    totalSupply: toBig(o.total_supply),
    totalAssets: toBig(o.total_assets),
    idleAssets: toBig(o.idle_assets),
    mgmtFeeBps: toNum(o.mgmt_fee_bps),
    perfFeeBps: toNum(o.perf_fee_bps),
    timelockSec: toNum(o.timelock_sec),
    marketsCount: toNum(o.markets_count),
    supplyQueue: Array.isArray(o.supply_queue) ? o.supply_queue.map(toStr) : [],
    withdrawQueue: Array.isArray(o.withdraw_queue) ? o.withdraw_queue.map(toStr) : [],
    allocations: allocs.map((a) => {
      const obj = a as JsonObj;
      return {
        key: toStr(obj.key),
        coreId: toStr(obj.core_id),
        marketId: toStr(obj.market_id),
        capAssets: toBig(obj.cap_assets),
        allocatedAssets: toBig(obj.allocated_assets),
        enabled: toBool(obj.enabled),
      };
    }),
    pendingTimelock: pendU64(o.pending_timelock),
    pendingMgmtFee: pendU64(o.pending_mgmt_fee),
    pendingPerfFee: pendU64(o.pending_perf_fee),
    pendingCaps: pCaps.map((c) => {
      const obj = c as JsonObj;
      return {
        key: toStr(obj.key),
        coreId: toStr(obj.core_id),
        marketId: toStr(obj.market_id),
        capAssets: toBig(obj.cap_assets),
        validAt: toNum(obj.valid_at),
      };
    }),
  };
}

export function decodeRegistry(o: JsonObj): RegistryOverview {
  const mkts = Array.isArray(o.markets) ? o.markets : [];
  return {
    activeCore: toStr(o.active_core),
    activeVault: toStr(o.active_vault),
    markets: mkts.map((m) => {
      const obj = m as JsonObj;
      return {
        marketId: toStr(obj.market_id),
        label: toStr(obj.label),
        corePath: toStr(obj.core_path),
        vaultPath: toStr(obj.vault_path),
        riskTier: toStr(obj.risk_tier),
        verified: toBool(obj.verified),
      };
    }),
  };
}

export function decodeOracleAdapter(o: JsonObj): OracleAdapterOverview {
  const feeds = Array.isArray(o.feeds) ? o.feeds : [];
  return {
    paused: toBool(o.paused),
    oracleV2Paused: toBool(o.oracle_v2_paused),
    feeds: feeds.map((f) => {
      const obj = f as JsonObj;
      return {
        feedId: toStr(obj.feed_id),
        maxAgeSec: toNum(obj.max_age_sec),
        safeModeStaleSec: toNum(obj.safe_mode_stale_sec),
        fixedUsd8: toBig(obj.fixed_usd8),
        depegGuardFeedId: toStr(obj.depeg_guard_feed_id),
        minDepegGuard8: toBig(obj.min_depeg_guard8),
        latestPriceUsd8: toBig(obj.latest_price_usd8),
        isSafeMode: toBool(obj.is_safe_mode),
      };
    }),
  };
}

export function decodeSwapDesk(o: JsonObj): SwapDeskOverview {
  const assets = Array.isArray(o.assets) ? o.assets : [];
  return {
    paused: toBool(o.paused),
    address: toStr(o.address),
    ausdInventory: toBig(o.ausd_inventory),
    ugnotInventory: toBig(o.ugnot_inventory),
    assets: assets.map((a) => {
      const obj = a as JsonObj;
      return {
        assetId: toStr(obj.asset_id),
        kind: toNum(obj.kind) as AssetKind,
        feedId: toStr(obj.feed_id),
        oracleSource: toStr(obj.oracle_source),
        spreadBps: toNum(obj.spread_bps),
        inventory: toBig(obj.inventory),
        enabled: toBool(obj.enabled),
      };
    }),
  };
}

export function decodeAstroLockAdapter(o: JsonObj): AstroLockAdapterOverview {
  const locks = Array.isArray(o.locks) ? o.locks : [];
  return {
    paused: toBool(o.paused),
    address: toStr(o.address),
    boundMarketId: toStr(o.bound_market_id),
    allpNavUsd8: toBig(o.allp_nav_usd8),
    allpValid: toBool(o.allp_valid),
    safeMode: toBool(o.safe_mode),
    totalSupply: toBig(o.total_supply),
    buyoutPoolAusd: toBig(o.buyout_pool_ausd),
    buyoutPoolShares: toBig(o.buyout_pool_shares),
    activeLockCount: toNum(o.active_lock_count),
    harvestFeeBps: toNum(o.harvest_fee_bps),
    keeperBountyBps: toNum(o.keeper_bounty_bps),
    totalRepaidAusd: toBig(o.total_repaid_ausd),
    totalHarvests: toBig(o.total_harvests),
    locks: locks.map((l) => {
      const obj = l as JsonObj;
      return {
        lockId: toBig(obj.lock_id),
        poolKey: toStr(obj.pool_key),
        tokenId: toStr(obj.token_id),
        liquidity: toBig(obj.liquidity),
        depositor: toStr(obj.depositor),
        shares: toBig(obj.shares),
        harvestCount: toBig(obj.harvest_count),
        totalRepaidAusd: toBig(obj.total_repaid_ausd),
      };
    }),
  };
}

export function decodeStoragePool(o: JsonObj): StoragePoolOverview {
  const leases = Array.isArray(o.leases) ? o.leases : [];
  return {
    address: toStr(o.address),
    paused: toBool(o.paused),
    ausdTokenKey: toStr(o.ausd_token_key),
    storagePriceUgnot: toBig(o.storage_price_ugnot),
    totalGnotAssets: toBig(o.total_gnot_assets),
    totalLeasedGnot: toBig(o.total_leased_gnot),
    idleUgnot: toBig(o.idle_ugnot),
    totalShares: toBig(o.total_shares),
    utilizationBps: toNum(o.utilization_bps),
    rentAprBps: toNum(o.rent_apr_bps),
    minCollRatioBps: toNum(o.min_coll_ratio_bps),
    liqRatioBps: toNum(o.liq_ratio_bps),
    protocolFeeBps: toNum(o.protocol_fee_bps),
    totalTenantAusd: toBig(o.total_tenant_ausd),
    totalUnclaimedYieldAusd: toBig(o.total_unclaimed_yield_ausd),
    yieldStreamRemainingAusd: toBig(o.yield_stream_remaining_ausd),
    treasuryFeeAusd: toBig(o.treasury_fee_ausd),
    insuranceReserveAusd: toBig(o.insurance_reserve_ausd),
    totalRentCollectedAusd: toBig(o.total_rent_collected_ausd),
    totalBountiesPaidAusd: toBig(o.total_bounties_paid_ausd),
    totalPrunedItems: toBig(o.total_pruned_items),
    totalFreedBytes: toBig(o.total_freed_bytes),
    activeLeaseCount: toNum(o.active_lease_count),
    leases: leases.map((l) => {
      const obj = l as JsonObj;
      return {
        leaseId: toBig(obj.lease_id),
        tenant: toStr(obj.tenant),
        sponsor: toStr(obj.sponsor),
        label: toStr(obj.label),
        targetRealmPath: toStr(obj.target_realm_path),
        leasedUgnot: toBig(obj.leased_ugnot),
        leasedBytes: toBig(obj.leased_bytes),
        ausdBalance: toBig(obj.ausd_balance),
        healthBps: toNum(obj.health_bps),
        bountyPerItemAusd: toBig(obj.bounty_per_item_ausd),
        maxBountySweepAusd: toBig(obj.max_bounty_sweep_ausd),
        totalRentPaidAusd: toBig(obj.total_rent_paid_ausd),
        totalPruned: toBig(obj.total_pruned),
        totalFreedBytes: toBig(obj.total_freed_bytes),
        totalBountyPaidAusd: toBig(obj.total_bounty_paid_ausd),
        hasPrunable: toBool(obj.has_prunable),
        expiredCount: toBig(obj.expired_count),
        createdAt: toNum(obj.created_at),
        lastRentAccrual: toNum(obj.last_rent_accrual),
        active: toBool(obj.active),
      };
    }),
  };
}

export function decodeStorageLender(o: JsonObj): StorageLenderView {
  return {
    user: toStr(o.user),
    shares: toBig(o.shares),
    gnotValue: toBig(o.gnot_value),
    pendingYieldAusd: toBig(o.pending_yield_ausd),
  };
}

export function decodeTTLBoard(o: JsonObj): TTLBoardOverview {
  const entries = Array.isArray(o.entries) ? o.entries : [];
  return {
    address: toStr(o.address),
    boundLeaseId: toBig(o.bound_lease_id),
    postFeeAusd: toBig(o.post_fee_ausd),
    totalFeesAusd: toBig(o.total_fees_ausd),
    totalEntries: toBig(o.total_entries),
    activeEntries: toBig(o.active_entries),
    expiredEntries: toBig(o.expired_entries),
    expiredCapped: toBool(o.expired_capped),
    storedBytes: toBig(o.stored_bytes),
    totalPruned: toBig(o.total_pruned),
    totalFreedBytes: toBig(o.total_freed_bytes),
    entries: entries.map((e) => {
      const obj = e as JsonObj;
      return {
        key: toStr(obj.key),
        owner: toStr(obj.owner),
        payload: toStr(obj.payload),
        createdAt: toNum(obj.created_at),
        expiresAt: toNum(obj.expires_at),
        estBytes: toBig(obj.est_bytes),
        expired: toBool(obj.expired),
      };
    }),
  };
}

// ---------------- Client ----------------

export interface AstroLendClientOptions {
  network?: NetworkId | AstroLendNetworkConfig;
  fetch?: FetchLike;
  timeoutMs?: number;
}

export class AstroLendClient {
  readonly config: AstroLendNetworkConfig;
  readonly oracle: AstroOracleFetcher;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;

  constructor(opts: AstroLendClientOptions = {}) {
    this.config =
      typeof opts.network === "object"
        ? opts.network
        : getNetworkPreset(opts.network ?? "onyx");
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.fetchImpl = opts.fetch ?? ((input, init) => fetch(input, init));
    this.oracle = new AstroOracleFetcher({
      aggregatorUrl: this.config.oraclePullUrl,
      timeoutMs: this.timeoutMs,
      fetch: this.fetchImpl,
    });
  }

  private async abciQuery(path: string, data: string): Promise<string> {
    const res = await this.fetchImpl(this.config.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "astrolend-sdk",
        method: "abci_query",
        params: { path, data: encodeBase64(data) },
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`RPC HTTP ${res.status} querying ${path}`);
    const body = (await res.json()) as {
      error?: { message?: string; data?: string };
      result?: { response?: { ResponseBase?: { Data?: string; Error?: unknown; Log?: string } } };
    };
    if (body.error) throw new Error(body.error.message || body.error.data || "RPC error");
    const rb = body.result?.response?.ResponseBase;
    if (rb?.Error) throw new Error(rb.Log || String(rb.Error));
    return rb?.Data ? decodeBase64(rb.Data) : "";
  }

  async qevalRaw(expr: string): Promise<string> {
    return this.abciQuery("vm/qeval", expr);
  }

  async qevalJSON<T = JsonObj>(expr: string): Promise<T> {
    const raw = await this.qevalRaw(expr);
    return parseJSONLossless<T>(qevalString(raw));
  }

  // ---------------- Readers ----------------

  async getMarkets(): Promise<MarketOverview[]> {
    const res = await this.qevalJSON<{ markets?: JsonObj[] }>(`${this.config.realms.coreV1}.ExportMarketsJSON()`);
    return (Array.isArray(res.markets) ? res.markets : []).map(decodeMarket);
  }

  async getMarket(marketId: string): Promise<MarketOverview> {
    const id = assertSafeId(marketId, "marketId");
    return decodeMarket(await this.qevalJSON<JsonObj>(`${this.config.realms.coreV1}.ExportMarketJSON(${quoteGno(id)})`));
  }

  async getPosition(marketId: string, user: string): Promise<PositionView> {
    const id = assertSafeId(marketId, "marketId");
    const addr = assertAddress(user, "user");
    return decodePosition(
      await this.qevalJSON<JsonObj>(`${this.config.realms.coreV1}.ExportPositionJSON(${quoteGno(id)}, ${quoteGno(addr)})`)
    );
  }

  async getBorrowPositions(marketId: string, offset = 0, limit = 100): Promise<{ total: number; positions: BorrowPositionRow[] }> {
    const id = assertSafeId(marketId, "marketId");
    const res = await this.qevalJSON<{ total?: unknown; positions?: JsonObj[] }>(
      `${this.config.realms.coreV1}.ExportBorrowPositionsJSON(${quoteGno(id)}, ${Math.trunc(offset)}, ${Math.trunc(limit)})`
    );
    return {
      total: toNum(res.total),
      positions: (Array.isArray(res.positions) ? res.positions : []).map((p) => ({
        user: toStr(p.user),
        supplyShares: toBig(p.supply_shares),
        borrowShares: toBig(p.borrow_shares),
        collateral: toBig(p.collateral),
      })),
    };
  }

  async getVault(): Promise<VaultOverview> {
    return decodeVault(await this.qevalJSON<JsonObj>(`${this.config.realms.vaultV1}.ExportVaultJSON()`));
  }

  async getRegistry(): Promise<RegistryOverview> {
    return decodeRegistry(await this.qevalJSON<JsonObj>(`${this.config.realms.registry}.ExportRegistryJSON()`));
  }

  async getOracleAdapter(): Promise<OracleAdapterOverview> {
    return decodeOracleAdapter(await this.qevalJSON<JsonObj>(`${this.config.realms.oracleAdapter}.ExportOracleAdapterJSON()`));
  }

  async getSwapDesk(): Promise<SwapDeskOverview | null> {
    if (!this.config.realms.swapDeskV1) return null;
    return decodeSwapDesk(await this.qevalJSON<JsonObj>(`${this.config.realms.swapDeskV1}.ExportSwapDeskJSON()`));
  }

  async getAstroLockAdapter(): Promise<AstroLockAdapterOverview | null> {
    if (!this.config.realms.adpAstroLock) return null;
    return decodeAstroLockAdapter(
      await this.qevalJSON<JsonObj>(`${this.config.realms.adpAstroLock}.ExportAstroLockAdapterJSON()`)
    );
  }

  private get storagePoolRealm(): string | undefined {
    return this.config.realms.storagePool ?? this.config.realms.storagePoolV2 ?? this.config.realms.storagePoolV1;
  }

  private get routerRealm(): string | undefined {
    return this.config.realms.router ?? this.config.realms.routerV2 ?? this.config.realms.routerV1;
  }

  private get ttlDemoRealm(): string | undefined {
    return this.config.realms.ttlDemo ?? this.config.realms.ttlDemoV2 ?? this.config.realms.ttlDemoV1;
  }

  async getAstroLockBalance(owner: string): Promise<bigint> {
    if (!this.config.realms.adpAstroLock) return 0n;
    const addr = assertAddress(owner, "owner");
    const raw = await this.qevalRaw(`${this.config.realms.adpAstroLock}.BalanceOf(${quoteGno(addr)})`);
    const v = raw.match(/\((-?\d+)\s+uint64\)/)?.[1];
    const bal = v ? BigInt(v) : 0n;
    if (bal < 0n) throw new Error("negative balance returned");
    return bal;
  }

  async getStoragePool(): Promise<StoragePoolOverview | null> {
    const pool = this.storagePoolRealm;
    if (!pool) return null;
    return decodeStoragePool(await this.qevalJSON<JsonObj>(`${pool}.ExportStoragePoolJSON()`));
  }

  async getStorageLender(user: string): Promise<StorageLenderView | null> {
    const pool = this.storagePoolRealm;
    if (!pool) return null;
    const addr = assertAddress(user, "user");
    return decodeStorageLender(await this.qevalJSON<JsonObj>(`${pool}.ExportLenderJSON(${quoteGno(addr)})`));
  }

  async getStoragePoolInvariant(): Promise<InvariantResult | null> {
    const pool = this.storagePoolRealm;
    if (!pool) return null;
    const raw = await this.qevalRaw(`${pool}.CheckInvariants()`);
    const err = qevalError(raw);
    return { ok: err === null, error: err ?? "" };
  }

  async getTTLBoard(): Promise<TTLBoardOverview | null> {
    const demo = this.ttlDemoRealm;
    if (!demo) return null;
    return decodeTTLBoard(await this.qevalJSON<JsonObj>(`${demo}.ExportBoardJSON()`));
  }

  async getPoRSnapshot(): Promise<PoRSnapshot> {
    const raw = await this.qevalRaw(`${this.config.realms.porV2}.ExportPoRJSON()`);
    return parsePoRExportJSON(qevalString(raw));
  }

  async checkInvariants(): Promise<{ core: InvariantResult; vault: InvariantResult }> {
    const [coreRaw, vaultRaw] = await Promise.all([
      this.qevalRaw(`${this.config.realms.coreV1}.CheckInvariants()`),
      this.qevalRaw(`${this.config.realms.vaultV1}.CheckInvariants()`),
    ]);
    const cErr = qevalError(coreRaw);
    const vErr = qevalError(vaultRaw);
    return {
      core: { ok: cErr === null, error: cErr ?? "" },
      vault: { ok: vErr === null, error: vErr ?? "" },
    };
  }

  async getTokenBalance(tokenRealm: string, owner: string): Promise<bigint> {
    const addr = assertAddress(owner, "owner");
    const raw = await this.qevalRaw(`${tokenRealm}.BalanceOf(${quoteGno(addr)})`);
    const v = raw.match(/\((-?\d+)\s+\w+\)/)?.[1];
    const bal = v ? BigInt(v) : 0n;
    if (bal < 0n) throw new Error("negative balance returned");
    return bal;
  }

  async getUgnotBalance(owner: string): Promise<bigint> {
    const addr = assertAddress(owner, "owner");
    const text = await this.abciQuery(`bank/balances/${addr}`, "");
    const m = /(\d+)ugnot/.exec(text);
    return m ? BigInt(m[1]!) : 0n;
  }

  // ---------------- Adena 1-Popup Manifest Builders ----------------

  private realmPathForTokenKey(tokenKey: string): string {
    for (const t of Object.values(this.config.tokens)) {
      if (t.registryKey === tokenKey && t.realmPath) return t.realmPath;
    }
    const dot = tokenKey.lastIndexOf(".");
    return dot > 0 ? tokenKey.slice(0, dot) : tokenKey;
  }

  private call(caller: string, pkgPath: string, func: string, args: string[], send = ""): AdenaMessage {
    return {
      type: "/vm.m_call",
      value: { caller, send, pkg_path: pkgPath, func, args },
    };
  }

  private approve(caller: string, tokenRealm: string, spenderPkgPath: string, amount: bigint): AdenaMessage {
    return this.call(caller, tokenRealm, "Approve", [derivePkgAddress(spenderPkgPath), amount.toString()]);
  }

  private manifest(label: string, messages: AdenaMessage[], gasWanted: number): TxManifest {
    return {
      label,
      messages,
      gasWanted,
      gasFee: Math.max(1_000_000, Math.ceil(gasWanted / 150)),
      memo: `AstroLend: ${label}`,
    };
  }

  private pullMessagesForAsset(
    caller: string,
    kind: AssetKind,
    tokenKey: string,
    spenderRealm: string,
    amount: bigint
  ): { pre: AdenaMessage[]; send: string } {
    if (amount === 0n) {
      return { pre: [], send: "" };
    }
    if (kind === 0) {
      return { pre: [], send: `${amount.toString()}ugnot` };
    }
    if (kind === 2) {
      // "allp" / "allp_v2" receipts live inside adp_astrolock_v2's internal ledger; TransferIn debits directly without lp_vault approval.
      if (tokenKey === "allp" || tokenKey === "allp_v2") {
        return { pre: [], send: "" };
      }
      const lpVault = this.config.realms.perpLpVault;
      if (!lpVault) throw new Error("perpLpVault realm is not configured for AssetCustomAdapter");
      // core_v1 pulls sALP/ALP through adpPerpLp (which calls lp_vault.SeniorTransferFrom/TransferFrom).
      const effectiveSpender =
        spenderRealm === this.config.realms.coreV1
          ? (this.config.realms.adpPerpLp ?? spenderRealm)
          : spenderRealm;
      const fn = tokenKey === "salp" ? "SeniorApprove" : "Approve";
      return {
        pre: [this.call(caller, lpVault, fn, [derivePkgAddress(effectiveSpender), amount.toString()])],
        send: "",
      };
    }
    const tokenRealm = this.realmPathForTokenKey(tokenKey);
    return { pre: [this.approve(caller, tokenRealm, spenderRealm, amount)], send: "" };
  }

  buildSupplyTx(p: {
    caller: string;
    market: Pick<MarketOverview, "marketId" | "loanKind" | "loanAsset" | "loanTokenKey">;
    assets: Amount;
    minShares?: Amount;
    onBehalf?: string;
  }): TxManifest {
    const caller = assertAddress(p.caller, "caller");
    const onBehalf = assertAddress(p.onBehalf ?? caller, "onBehalf");
    const assets = toU64(p.assets, "assets");
    if (assets === 0n) throw new RangeError("assets must be > 0");
    const minSh = toU64(p.minShares ?? 0n, "minShares");
    const mId = assertSafeId(p.market.marketId, "marketId");
    const { pre, send } = this.pullMessagesForAsset(caller, p.market.loanKind, p.market.loanTokenKey, this.config.realms.coreV1, assets);
    return this.manifest(
      `Supply ${p.market.loanAsset}`,
      [...pre, this.call(caller, this.config.realms.coreV1, "Supply", [mId, assets.toString(), minSh.toString(), onBehalf], send)],
      GAS_PRESETS.supply
    );
  }

  buildWithdrawTx(p: {
    caller: string;
    marketId: string;
    assets?: Amount;
    shares?: Amount;
    onBehalf?: string;
    receiver?: string;
  }): TxManifest {
    const caller = assertAddress(p.caller, "caller");
    const onBehalf = assertAddress(p.onBehalf ?? caller, "onBehalf");
    const receiver = assertAddress(p.receiver ?? caller, "receiver");
    const assets = toU64(p.assets ?? 0n, "assets");
    const shares = toU64(p.shares ?? 0n, "shares");
    if ((assets === 0n) === (shares === 0n)) throw new RangeError("specify exactly one of assets or shares");
    const mId = assertSafeId(p.marketId, "marketId");
    return this.manifest(
      "Withdraw supply",
      [this.call(caller, this.config.realms.coreV1, "Withdraw", [mId, assets.toString(), shares.toString(), onBehalf, receiver])],
      GAS_PRESETS.withdraw
    );
  }

  buildSupplyCollateralTx(p: {
    caller: string;
    market: Pick<MarketOverview, "marketId" | "collKind" | "collAsset" | "collTokenKey">;
    amount: Amount;
    onBehalf?: string;
    auxData?: string;
  }): TxManifest {
    const caller = assertAddress(p.caller, "caller");
    const onBehalf = assertAddress(p.onBehalf ?? caller, "onBehalf");
    const amount = toU64(p.amount, "amount");
    if (amount === 0n) throw new RangeError("amount must be > 0");
    const mId = assertSafeId(p.market.marketId, "marketId");
    const { pre, send } = this.pullMessagesForAsset(caller, p.market.collKind, p.market.collTokenKey, this.config.realms.coreV1, amount);
    return this.manifest(
      `Deposit ${p.market.collAsset} collateral`,
      [...pre, this.call(caller, this.config.realms.coreV1, "SupplyCollateral", [mId, amount.toString(), onBehalf, p.auxData ?? ""], send)],
      GAS_PRESETS.supplyCollateral
    );
  }

  buildWithdrawCollateralTx(p: {
    caller: string;
    marketId: string;
    amount: Amount;
    onBehalf?: string;
    receiver?: string;
    packedObs?: string;
  }): TxManifest {
    const caller = assertAddress(p.caller, "caller");
    const onBehalf = assertAddress(p.onBehalf ?? caller, "onBehalf");
    const receiver = assertAddress(p.receiver ?? caller, "receiver");
    const amount = toU64(p.amount, "amount");
    if (amount === 0n) throw new RangeError("amount must be > 0");
    const mId = assertSafeId(p.marketId, "marketId");
    return this.manifest(
      "Withdraw collateral",
      [
        this.call(caller, this.config.realms.coreV1, "WithdrawCollateral", [
          mId,
          amount.toString(),
          onBehalf,
          receiver,
          assertPackedObs(p.packedObs),
        ]),
      ],
      GAS_PRESETS.withdrawCollateral
    );
  }

  buildBorrowTx(p: {
    caller: string;
    marketId: string;
    assets: Amount;
    maxShares?: Amount;
    onBehalf?: string;
    receiver?: string;
    packedObs: string;
  }): TxManifest {
    const caller = assertAddress(p.caller, "caller");
    const onBehalf = assertAddress(p.onBehalf ?? caller, "onBehalf");
    const receiver = assertAddress(p.receiver ?? caller, "receiver");
    const assets = toU64(p.assets, "assets");
    if (assets === 0n) throw new RangeError("assets must be > 0");
    const maxSh = toU64(p.maxShares ?? 0n, "maxShares");
    const mId = assertSafeId(p.marketId, "marketId");
    return this.manifest(
      "Borrow assets",
      [
        this.call(caller, this.config.realms.coreV1, "Borrow", [
          mId,
          assets.toString(),
          maxSh.toString(),
          onBehalf,
          receiver,
          assertPackedObs(p.packedObs),
        ]),
      ],
      GAS_PRESETS.borrow
    );
  }

  buildRepayTx(p: {
    caller: string;
    market: Pick<MarketOverview, "marketId" | "loanKind" | "loanAsset" | "loanTokenKey">;
    assets?: Amount;
    shares?: Amount;
    maxApproveAssets?: Amount;
    onBehalf?: string;
  }): TxManifest {
    const caller = assertAddress(p.caller, "caller");
    const onBehalf = assertAddress(p.onBehalf ?? caller, "onBehalf");
    const assets = toU64(p.assets ?? 0n, "assets");
    const shares = toU64(p.shares ?? 0n, "shares");
    if ((assets === 0n) === (shares === 0n)) throw new RangeError("specify exactly one of assets or shares");
    const approveAmt = p.maxApproveAssets !== undefined ? toU64(p.maxApproveAssets, "maxApproveAssets") : assets;
    if (approveAmt === 0n) throw new RangeError("maxApproveAssets must be > 0 when repaying by shares");
    const mId = assertSafeId(p.market.marketId, "marketId");
    const { pre, send } = this.pullMessagesForAsset(caller, p.market.loanKind, p.market.loanTokenKey, this.config.realms.coreV1, approveAmt);
    return this.manifest(
      `Repay ${p.market.loanAsset}`,
      [...pre, this.call(caller, this.config.realms.coreV1, "Repay", [mId, assets.toString(), shares.toString(), onBehalf], send)],
      GAS_PRESETS.repay
    );
  }

  buildLiquidateTx(p: {
    caller: string;
    market: Pick<MarketOverview, "marketId" | "loanKind" | "loanTokenKey">;
    borrower: string;
    seizedAssets?: Amount;
    repaidShares?: Amount;
    maxRepayAllowance: Amount;
    receiver?: string;
    packedObs: string;
  }): TxManifest {
    const caller = assertAddress(p.caller, "caller");
    const borrower = assertAddress(p.borrower, "borrower");
    const receiver = assertAddress(p.receiver ?? caller, "receiver");
    const seized = toU64(p.seizedAssets ?? 0n, "seizedAssets");
    const repaidSh = toU64(p.repaidShares ?? 0n, "repaidShares");
    if ((seized === 0n) === (repaidSh === 0n)) throw new RangeError("specify exactly one of seizedAssets or repaidShares");
    const allow = toU64(p.maxRepayAllowance, "maxRepayAllowance");
    const mId = assertSafeId(p.market.marketId, "marketId");
    const { pre, send } = this.pullMessagesForAsset(caller, p.market.loanKind, p.market.loanTokenKey, this.config.realms.coreV1, allow);
    return this.manifest(
      "Liquidate borrower",
      [
        ...pre,
        this.call(
          caller,
          this.config.realms.coreV1,
          "Liquidate",
          [mId, borrower, seized.toString(), repaidSh.toString(), receiver, assertPackedObs(p.packedObs)],
          send
        ),
      ],
      GAS_PRESETS.liquidate
    );
  }

  buildVaultDepositTx(p: {
    caller: string;
    assets: Amount;
    minShares?: Amount;
    receiver?: string;
  }): TxManifest {
    const caller = assertAddress(p.caller, "caller");
    const receiver = assertAddress(p.receiver ?? caller, "receiver");
    const assets = toU64(p.assets, "assets");
    if (assets === 0n) throw new RangeError("assets must be > 0");
    const minSh = toU64(p.minShares ?? 0n, "minShares");
    return this.manifest(
      "Deposit to Prime aUSD Vault",
      [
        this.approve(caller, this.config.realms.ausd, this.config.realms.vaultV1, assets),
        this.call(caller, this.config.realms.vaultV1, "Deposit", [assets.toString(), minSh.toString(), receiver]),
      ],
      GAS_PRESETS.vaultDeposit
    );
  }

  buildVaultWithdrawTx(p: {
    caller: string;
    assets?: Amount;
    shares?: Amount;
    owner?: string;
    receiver?: string;
  }): TxManifest {
    const caller = assertAddress(p.caller, "caller");
    const owner = assertAddress(p.owner ?? caller, "owner");
    const receiver = assertAddress(p.receiver ?? caller, "receiver");
    const assets = toU64(p.assets ?? 0n, "assets");
    const shares = toU64(p.shares ?? 0n, "shares");
    if ((assets === 0n) === (shares === 0n)) throw new RangeError("specify exactly one of assets or shares");
    return this.manifest(
      "Withdraw from Prime aUSD Vault",
      [this.call(caller, this.config.realms.vaultV1, "Withdraw", [assets.toString(), shares.toString(), owner, receiver])],
      GAS_PRESETS.vaultWithdraw
    );
  }

  buildTestnetFaucetTx(p: { caller: string; tokenRealm: string }): TxManifest {
    const caller = assertAddress(p.caller, "caller");
    if (!p.tokenRealm) throw new Error("tokenRealm is required");
    return this.manifest("Testnet Faucet", [this.call(caller, p.tokenRealm, "Faucet", [])], GAS_PRESETS.faucet);
  }

  /** Builds a 1-popup atomic Flash-Loop tx: SetAuthorization(router, true) + [Approve coll] + router_v1.LeverageLong + SetAuthorization(router, false). */
  buildLeverageLongTx(p: {
    caller: string;
    market: Pick<MarketOverview, "marketId" | "collKind" | "collAsset" | "collTokenKey">;
    userCollAmt: Amount;
    flashAusdAmt: Amount;
    minCollSwapped?: Amount;
    maxBorrowShares?: Amount;
    packedObs: string;
  }): TxManifest {
    const router = this.routerRealm;
    if (!router) throw new Error("router realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const userColl = toU64(p.userCollAmt, "userCollAmt");
    const flashAusd = toU64(p.flashAusdAmt, "flashAusdAmt");
    if (flashAusd === 0n) throw new RangeError("flashAusdAmt must be > 0");
    const minColl = toU64(p.minCollSwapped ?? 0n, "minCollSwapped");
    const maxSh = toU64(p.maxBorrowShares ?? 0n, "maxBorrowShares");
    const mId = assertSafeId(p.market.marketId, "marketId");
    const routerAddr = derivePkgAddress(router);

    const { pre, send } = this.pullMessagesForAsset(
      caller,
      p.market.collKind,
      p.market.collTokenKey,
      router,
      userColl
    );

    const msgs: AdenaMessage[] = [
      ...pre,
      this.call(caller, this.config.realms.coreV1, "SetAuthorization", [routerAddr, "true"]),
      this.call(
        caller,
        router,
        "LeverageLong",
        [mId, userColl.toString(), flashAusd.toString(), minColl.toString(), maxSh.toString(), assertPackedObs(p.packedObs)],
        send
      ),
      this.call(caller, this.config.realms.coreV1, "SetAuthorization", [routerAddr, "false"]),
    ];
    return this.manifest(`1-Click Leverage ${p.market.collAsset.toUpperCase()}`, msgs, GAS_PRESETS.leverageLong);
  }

  /** Builds a 1-popup atomic Deleverage unwind tx via router_v1.Deleverage. */
  buildDeleverageTx(p: {
    caller: string;
    marketId: string;
    collToSwap: Amount;
    repayShares: Amount;
    minAusdOut?: Amount;
    packedObs: string;
  }): TxManifest {
    const router = this.routerRealm;
    if (!router) throw new Error("router realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const collToSwap = toU64(p.collToSwap, "collToSwap");
    const repayShares = toU64(p.repayShares, "repayShares");
    if (collToSwap === 0n || repayShares === 0n) throw new RangeError("collToSwap and repayShares must be > 0");
    const minAusd = toU64(p.minAusdOut ?? 0n, "minAusdOut");
    const mId = assertSafeId(p.marketId, "marketId");
    const routerAddr = derivePkgAddress(router);

    return this.manifest(
      "1-Click Deleverage Position",
      [
        this.call(caller, this.config.realms.coreV1, "SetAuthorization", [routerAddr, "true"]),
        this.call(caller, router, "Deleverage", [
          mId,
          collToSwap.toString(),
          repayShares.toString(),
          minAusd.toString(),
          assertPackedObs(p.packedObs),
        ]),
        this.call(caller, this.config.realms.coreV1, "SetAuthorization", [routerAddr, "false"]),
      ],
      GAS_PRESETS.deleverage
    );
  }

  buildProposeAndPledgeLock(p: { caller: string; lockId: Amount; packedObs?: string }): TxManifest {
    const adp = this.config.realms.adpAstroLock;
    const locker = this.config.realms.astrolock;
    if (!adp || !locker) throw new Error("adpAstroLock or astrolock realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const id = toU64(p.lockId, "lockId");
    const adpAddr = derivePkgAddress(adp);
    return this.manifest(
      "Pledge AstroLock LP",
      [
        this.call(caller, adp, "ReservePledge", [id.toString()]),
        this.call(caller, locker, "TransferLockOwnership", [id.toString(), adpAddr]),
        this.call(caller, adp, "PledgeLock", [id.toString(), assertPackedObs(p.packedObs)]),
      ],
      GAS_PRESETS.pledgeLock
    );
  }

  buildUnpledgeLock(p: { caller: string; lockId: Amount }): TxManifest {
    const adp = this.config.realms.adpAstroLock;
    if (!adp) throw new Error("adpAstroLock realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const id = toU64(p.lockId, "lockId");
    return this.manifest(
      "Unpledge AstroLock LP",
      [this.call(caller, adp, "UnpledgeLock", [id.toString()])],
      GAS_PRESETS.unpledgeLock
    );
  }

  buildClaimLock(p: { caller: string; lockId: Amount }): TxManifest {
    const adp = this.config.realms.adpAstroLock;
    if (!adp) throw new Error("adpAstroLock realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const id = toU64(p.lockId, "lockId");
    return this.manifest(
      "Claim Seized AstroLock LP",
      [this.call(caller, adp, "ClaimLock", [id.toString()])],
      GAS_PRESETS.unpledgeLock
    );
  }

  buildReclaimUnpledgedLock(p: { caller: string; lockId: Amount }): TxManifest {
    const adp = this.config.realms.adpAstroLock;
    if (!adp) throw new Error("adpAstroLock realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const id = toU64(p.lockId, "lockId");
    return this.manifest(
      "Reclaim Unpledged AstroLock LP",
      [this.call(caller, adp, "ReclaimUnpledgedLock", [id.toString()])],
      GAS_PRESETS.reclaimLock
    );
  }

  buildBuyoutSeizedLock(p: { caller: string; lockId: Amount; maxAusdPay: Amount; packedObs: string }): TxManifest {
    const adp = this.config.realms.adpAstroLock;
    if (!adp) throw new Error("adpAstroLock realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const id = toU64(p.lockId, "lockId");
    const maxPay = toU64(p.maxAusdPay, "maxAusdPay");
    if (maxPay === 0n) throw new RangeError("maxAusdPay must be > 0");
    return this.manifest(
      `Buyout Seized AstroLock #${id}`,
      [
        this.approve(caller, this.config.realms.ausd, adp, maxPay),
        this.call(caller, adp, "BuyoutSeizedLock", [id.toString(), maxPay.toString(), assertPackedObs(p.packedObs)]),
      ],
      GAS_PRESETS.buyoutLock
    );
  }

  buildRedeemBuyoutAusd(p: { caller: string; shares: Amount }): TxManifest {
    const adp = this.config.realms.adpAstroLock;
    if (!adp) throw new Error("adpAstroLock realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const shares = toU64(p.shares, "shares");
    if (shares === 0n) throw new RangeError("shares must be > 0");
    return this.manifest(
      "Redeem ALLP_V2 Buyout Proceeds",
      [this.call(caller, adp, "RedeemBuyoutAusd", [shares.toString()])],
      GAS_PRESETS.redeemBuyout
    );
  }

  buildHarvestAndRepay(p: { caller: string; lockId: Amount; marketId?: string; packedObs?: string }): TxManifest {
    const adp = this.config.realms.adpAstroLock;
    if (!adp) throw new Error("adpAstroLock realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const id = toU64(p.lockId, "lockId");
    const mId = p.marketId ? assertSafeId(p.marketId, "marketId") : "";
    return this.manifest(
      "Harvest LP Fees & Auto-Repay",
      [this.call(caller, adp, "HarvestAndRepay", [id.toString(), mId, assertPackedObs(p.packedObs)])],
      GAS_PRESETS.harvestRepay
    );
  }

  // ---------------- Gno Storage Pool & TTL Showcase Builders ----------------

  buildStorageDepositGnotTx(p: { caller: string; ugnotAmount: Amount }): TxManifest {
    const pool = this.storagePoolRealm;
    if (!pool) throw new Error("storagePool realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const amt = toU64(p.ugnotAmount, "ugnotAmount");
    if (amt === 0n) throw new RangeError("ugnotAmount must be > 0");
    return this.manifest(
      "Supply GNOT to Storage Pool",
      [this.call(caller, pool, "DepositGnot", [], `${amt}ugnot`)],
      GAS_PRESETS.storageDeposit
    );
  }

  buildStorageWithdrawGnotTx(p: { caller: string; assets?: Amount; shares?: Amount }): TxManifest {
    const pool = this.storagePoolRealm;
    if (!pool) throw new Error("storagePool realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const assets = toU64(p.assets ?? 0n, "assets");
    const shares = toU64(p.shares ?? 0n, "shares");
    if ((assets === 0n) === (shares === 0n)) {
      throw new RangeError("specify exactly one of assets or shares > 0");
    }
    return this.manifest(
      "Withdraw GNOT from Storage Pool",
      [this.call(caller, pool, "WithdrawGnot", [assets.toString(), shares.toString()])],
      GAS_PRESETS.storageWithdraw
    );
  }

  buildStorageClaimYieldTx(p: { caller: string }): TxManifest {
    const pool = this.storagePoolRealm;
    if (!pool) throw new Error("storagePool realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    return this.manifest(
      "Claim Storage Rent Yield (aUSD)",
      [this.call(caller, pool, "ClaimYield", [])],
      GAS_PRESETS.storageClaimYield
    );
  }

  buildStorageOpenLeaseTx(p: {
    caller: string;
    label: string;
    targetRealmPath?: string;
    sponsorAddr: string;
    leasedUgnot: Amount;
    ausdDeposit: Amount;
    bountyPerItemAusd?: Amount;
    maxBountySweepAusd?: Amount;
    packedObs?: string;
  }): TxManifest {
    const pool = this.storagePoolRealm;
    if (!pool) throw new Error("storagePool realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const sponsor = assertAddress(p.sponsorAddr, "sponsorAddr");
    const label = assertCleanText(p.label, "label", 64, false);
    const targetRealmPath = assertPkgPath(p.targetRealmPath ?? "", "targetRealmPath", true);
    const leasedUgnot = toU64(p.leasedUgnot, "leasedUgnot");
    const ausdDeposit = toU64(p.ausdDeposit, "ausdDeposit");
    if (leasedUgnot < 100_000n || ausdDeposit === 0n) {
      throw new RangeError("leasedUgnot must be >= 100000 and ausdDeposit > 0");
    }
    const bountyItem = toU64(p.bountyPerItemAusd ?? 150_000n, "bountyPerItemAusd");
    const maxBounty = toU64(p.maxBountySweepAusd ?? 1_500_000n, "maxBountySweepAusd");

    return this.manifest(
      `Open Storage Lease (${label})`,
      [
        this.approve(caller, this.config.realms.ausd, pool, ausdDeposit),
        this.call(caller, pool, "OpenLease", [
          label,
          targetRealmPath,
          sponsor,
          leasedUgnot.toString(),
          ausdDeposit.toString(),
          bountyItem.toString(),
          maxBounty.toString(),
          assertPackedObs(p.packedObs),
        ]),
      ],
      GAS_PRESETS.storageOpenLease
    );
  }

  buildStorageTopUpRentTx(p: { caller: string; leaseId: Amount; ausdAmount: Amount }): TxManifest {
    const pool = this.storagePoolRealm;
    if (!pool) throw new Error("storagePool realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    const amt = toU64(p.ausdAmount, "ausdAmount");
    if (amt === 0n) throw new RangeError("ausdAmount must be > 0");
    return this.manifest(
      `Top-Up Storage Rent #${leaseId}`,
      [
        this.approve(caller, this.config.realms.ausd, pool, amt),
        this.call(caller, pool, "TopUpRentAusd", [leaseId.toString(), amt.toString()]),
      ],
      GAS_PRESETS.storageTopUp
    );
  }

  buildStorageWithdrawExcessAusdTx(p: {
    caller: string;
    leaseId: Amount;
    ausdAmount: Amount;
    packedObs: string;
  }): TxManifest {
    const pool = this.storagePoolRealm;
    if (!pool) throw new Error("storagePool realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    const amt = toU64(p.ausdAmount, "ausdAmount");
    if (amt === 0n) throw new RangeError("ausdAmount must be > 0");
    return this.manifest(
      `Withdraw Excess Rent #${leaseId}`,
      [this.call(caller, pool, "WithdrawExcessAusd", [leaseId.toString(), amt.toString(), assertPackedObs(p.packedObs)])],
      GAS_PRESETS.storageTopUp
    );
  }

  buildStorageSetLeaseBountyTx(p: {
    caller: string;
    leaseId: Amount;
    bountyPerItemAusd: Amount;
    maxBountySweepAusd: Amount;
  }): TxManifest {
    const pool = this.storagePoolRealm;
    if (!pool) throw new Error("storagePool realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    const perItem = toU64(p.bountyPerItemAusd, "bountyPerItemAusd");
    const maxSweep = toU64(p.maxBountySweepAusd, "maxBountySweepAusd");
    return this.manifest(
      `Update Lease #${leaseId} Bounty`,
      [this.call(caller, pool, "SetLeaseBounty", [leaseId.toString(), perItem.toString(), maxSweep.toString()])],
      GAS_PRESETS.storageTopUp
    );
  }

  buildStorageUnbindPrunableTx(p: { caller: string; leaseId: Amount }): TxManifest {
    const pool = this.storagePoolRealm;
    if (!pool) throw new Error("storagePool realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    return this.manifest(
      `Unbind Prunable #${leaseId}`,
      [this.call(caller, pool, "UnbindPrunable", [leaseId.toString()])],
      GAS_PRESETS.storageTopUp
    );
  }

  buildStorageRepayTx(p: { caller: string; leaseId: Amount; ugnotAmount: Amount }): TxManifest {
    const pool = this.storagePoolRealm;
    if (!pool) throw new Error("storagePool realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    const amt = toU64(p.ugnotAmount, "ugnotAmount");
    if (amt === 0n) throw new RangeError("ugnotAmount must be > 0");
    return this.manifest(
      `Repay Storage GNOT #${leaseId}`,
      [this.call(caller, pool, "RepayStorageGnot", [leaseId.toString()], `${amt}ugnot`)],
      GAS_PRESETS.storageRepay
    );
  }

  buildStorageSweepTx(p: {
    caller: string;
    leaseId: Amount;
    maxItems?: number;
    minBountyAusd?: Amount;
    returnUgnot?: Amount;
    packedObs?: string;
  }): TxManifest {
    const pool = this.storagePoolRealm;
    if (!pool) throw new Error("storagePool realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    const maxItems = Math.max(1, Math.min(100, Math.trunc(p.maxItems ?? 25)));
    const minBounty = toU64(p.minBountyAusd ?? 0n, "minBountyAusd");
    const ret = toU64(p.returnUgnot ?? 0n, "returnUgnot");
    const send = ret > 0n ? `${ret}ugnot` : "";
    const args = pool.endsWith("_v1")
      ? [leaseId.toString(), String(maxItems)]
      : [leaseId.toString(), String(maxItems), minBounty.toString(), assertPackedObs(p.packedObs)];
    return this.manifest(
      `Sweep Expired State #${leaseId}`,
      [this.call(caller, pool, "SweepLease", args, send)],
      GAS_PRESETS.storageSweep
    );
  }

  buildPostEphemeralTx(p: {
    caller: string;
    category: string;
    title: string;
    payload: string;
    ttlSec: number;
    postFeeAusd?: Amount;
  }): TxManifest {
    const demo = this.ttlDemoRealm;
    if (!demo) throw new Error("ttlDemo realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const cat = assertCleanText(p.category, "category", 32, false);
    const title = assertCleanText(p.title, "title", 80, false);
    const payload = assertCleanText(p.payload, "payload", 2048, true);
    const ttlSec = Math.max(60, Math.trunc(p.ttlSec));
    const defaultFee = demo.endsWith("_v1") ? 0n : 200_000n;
    const fee = toU64(p.postFeeAusd ?? defaultFee, "postFeeAusd");
    const msgs: AdenaMessage[] = [];
    if (fee > 0n) {
      msgs.push(this.approve(caller, this.config.realms.ausd, demo, fee));
    }
    msgs.push(this.call(caller, demo, "PostEphemeral", [cat, title, payload, String(ttlSec)]));
    return this.manifest("Post Expiring Record (TTL)", msgs, GAS_PRESETS.postEphemeral);
  }

  private resolveOracleFeedId(feedId: string): string {
    if (feedId === "AUSD/USD" || feedId === "SALP/USD" || feedId === "ALP/USD") {
      return "USDC/USD";
    }
    if (feedId === "ALLP/USD") {
      return "ETH/USD";
    }
    return feedId;
  }

  async withFreshPrice(
    feedId: string,
    build: (packedObs: string) => TxManifest,
    opts: PullOptions = {},
    loanFeedId?: string
  ): Promise<TxManifest> {
    const f1 = this.resolveOracleFeedId(feedId);
    const obs1 = await this.oracle.fetchPackedObs(f1, opts);
    if (!loanFeedId) {
      return build(obs1);
    }
    const f2 = this.resolveOracleFeedId(loanFeedId);
    const obs2 = f2 === f1 ? obs1 : await this.oracle.fetchPackedObs(f2, opts);
    return build(packObsPair(obs1, obs2));
  }
}

// ---------------- Adena Execution ----------------

export interface ExecuteOptions {
  expectedChainId?: string;
  expectedCaller?: string;
}

export async function executeManifest(
  adena: AdenaProvider,
  manifest: TxManifest,
  opts: ExecuteOptions = {}
): Promise<{ hash?: string; height?: string }> {
  if (!Array.isArray(manifest.messages) || manifest.messages.length === 0) {
    throw new Error("manifest contains no messages");
  }
  if (!Number.isSafeInteger(manifest.gasWanted) || manifest.gasWanted <= 0 || manifest.gasWanted > 1_000_000_000) {
    throw new Error(`invalid gasWanted in manifest: ${manifest.gasWanted}`);
  }
  if (opts.expectedChainId || opts.expectedCaller) {
    const acc = await adena.GetAccount();
    if (!acc.data?.address) throw new Error(acc.message || "unable to read active Adena account");
    if (opts.expectedChainId && (!acc.data.chainId || acc.data.chainId !== opts.expectedChainId)) {
      throw new Error(`Adena is on "${acc.data.chainId || "unknown"}" but the dApp targets "${opts.expectedChainId}"`);
    }
    if (opts.expectedCaller && acc.data.address !== opts.expectedCaller) {
      throw new Error(`active Adena account changed to ${acc.data.address}; reconnect before signing`);
    }
  }
  for (const m of manifest.messages) {
    if (!SAFE_PKG_RE.test(m.value.pkg_path) || !SAFE_FUNC_RE.test(m.value.func)) {
      throw new Error(`unsafe manifest call target: ${m.value.pkg_path}.${m.value.func}`);
    }
    if (!isGnoAddress(m.value.caller)) {
      throw new Error("invalid manifest caller address");
    }
    if (opts.expectedCaller && m.value.caller !== opts.expectedCaller) {
      throw new Error("manifest caller does not match connected account");
    }
  }
  const res = await adena.DoContract({
    messages: manifest.messages,
    gasFee: manifest.gasFee,
    gasWanted: manifest.gasWanted,
    memo: manifest.memo,
  });
  if (res.status !== "success" || (typeof res.code === "number" && res.code !== 0)) {
    throw new Error(res.message || "transaction rejected or failed");
  }
  return res.data ?? {};
}

function posixQuote(s: string): string {
  return `'${s.replace(/[\x00-\x1f\x7f]/g, " ").replace(/'/g, `'\\''`)}'`;
}

export function buildGnokeyCli(manifest: TxManifest, chainId: string, remote: string, keyName = "mykey"): string {
  const key = /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(keyName) ? keyName : posixQuote(keyName);
  return manifest.messages
    .map((m) => {
      const args = m.value.args.map((a) => ` -args=${posixQuote(a)}`).join("");
      const send = m.value.send ? ` -send=${posixQuote(m.value.send)}` : "";
      return (
        `gnokey maketx call -pkgpath=${posixQuote(m.value.pkg_path)} -func=${posixQuote(m.value.func)}${args}${send}` +
        ` -gas-fee=${manifest.gasFee}ugnot -gas-wanted=${manifest.gasWanted} -max-deposit=10000000ugnot` +
        ` -chainid=${posixQuote(chainId)} -remote=${posixQuote(remote)} -broadcast -- ${key}`
      );
    })
    .join("\n");
}
