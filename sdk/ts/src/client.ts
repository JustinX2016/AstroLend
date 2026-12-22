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
  StGnotAdapterOverview,
  StorageGrantsOverview,
  StorageLeaseView,
  StorageLenderView,
  StoragePoolOverview,
  StorageRegistryOverview,
  SwapDeskOverview,
  TTLBoardOverview,
  TTLShowcaseOverview,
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
  if (/["\\]/.test(v)) throw new Error(`invalid quotes or backslash in ${name}`);
  return v;
}

function assertSafeInt(value: number, name: string, min: number, max: number): number {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a safe integer in [${min}, ${max}]`);
  }
  return value;
}

export function isLeverageSupportedMarket(
  market: Pick<MarketOverview, "collKind" | "collAsset" | "collTokenKey">
): boolean {
  const asset = (market.collAsset || "").toLowerCase();
  const key = (market.collTokenKey || "").toLowerCase();
  if (asset.startsWith("stgnot") || key.startsWith("stgnot")) return false;
  if (asset.startsWith("allp") || key.startsWith("allp")) return false;
  return true;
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
  const rawVer = toStr(o.oracle_version);
  return {
    oracleVersion: rawVer === "v3" ? "v3" : "v2",
    paused: toBool(o.paused),
    oracleV2Paused: toBool(o.oracle_v2_paused),
    oracleV3Paused: toBool(o.oracle_v3_paused),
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

export function decodeStorageLease(obj: JsonObj): StorageLeaseView {
  return {
    leaseId: toBig(obj.lease_id),
    tenant: toStr(obj.tenant),
    sponsor: toStr(obj.sponsor),
    refundRecipient: toStr(obj.refund_recipient),
    isSponsored: toBool(obj.is_sponsored),
    label: toStr(obj.label),
    targetRealmPath: toStr(obj.target_realm_path),
    leasedUgnot: toBig(obj.leased_ugnot),
    leasedBytes: toBig(obj.leased_bytes),
    ausdBalance: toBig(obj.ausd_balance),
    healthBps: toNum(obj.health_bps),
    bountyPerItemAusd: toBig(obj.bounty_per_item_ausd),
    maxBountyPerItemAusd: toBig(obj.max_bounty_per_item_ausd),
    liveBountyPerItemAusd: toBig(obj.live_bounty_per_item_ausd),
    maxBountySweepAusd: toBig(obj.max_bounty_sweep_ausd),
    totalRentPaidAusd: toBig(obj.total_rent_paid_ausd),
    totalOriginationFeeAusd: toBig(obj.total_origination_fee_ausd),
    totalPruned: toBig(obj.total_pruned),
    totalFreedBytes: toBig(obj.total_freed_bytes),
    totalBountyPaidAusd: toBig(obj.total_bounty_paid_ausd),
    hasPrunable: toBool(obj.has_prunable),
    expiredCount: toBig(obj.expired_count),
    oldestExpiredAt: toNum(obj.oldest_expired_at),
    createdAt: toNum(obj.created_at),
    lastRentAccrual: toNum(obj.last_rent_accrual),
    active: toBool(obj.active),
  };
}

export function decodeStoragePool(o: JsonObj): StoragePoolOverview {
  const leases = Array.isArray(o.leases) ? o.leases : [];
  return {
    address: toStr(o.address),
    paused: toBool(o.paused),
    ausdTokenKey: toStr(o.ausd_token_key),
    bountyPolicyId: toStr(o.bounty_policy_id),
    storagePriceUgnot: toBig(o.storage_price_ugnot),
    totalGnotAssets: toBig(o.total_gnot_assets),
    totalLeasedGnot: toBig(o.total_leased_gnot),
    idleUgnot: toBig(o.idle_ugnot),
    totalShares: toBig(o.total_shares),
    sharePriceWad: toBig(o.share_price_wad),
    utilizationBps: toNum(o.utilization_bps),
    rentAprBps: toNum(o.rent_apr_bps),
    minCollRatioBps: toNum(o.min_coll_ratio_bps),
    liqRatioBps: toNum(o.liq_ratio_bps),
    originationFeeBps: toNum(o.origination_fee_bps),
    protocolFeeBps: toNum(o.protocol_fee_bps),
    sweeperProtoFeeBps: toNum(o.sweeper_proto_fee_bps),
    insuranceReserveBps: toNum(o.insurance_reserve_bps),
    totalTenantAusd: toBig(o.total_tenant_ausd),
    totalUnclaimedYieldAusd: toBig(o.total_unclaimed_yield_ausd),
    yieldStreamRemainingAusd: toBig(o.yield_stream_remaining_ausd),
    treasuryFeeAusd: toBig(o.treasury_fee_ausd),
    insuranceReserveAusd: toBig(o.insurance_reserve_ausd),
    totalRentCollectedAusd: toBig(o.total_rent_collected_ausd),
    totalOriginationFeesAusd: toBig(o.total_origination_fees_ausd),
    totalSweeperFeesAusd: toBig(o.total_sweeper_fees_ausd),
    totalBountiesPaidAusd: toBig(o.total_bounties_paid_ausd),
    totalPrunedItems: toBig(o.total_pruned_items),
    totalFreedBytes: toBig(o.total_freed_bytes),
    totalBadDebtUgnot: toBig(o.total_bad_debt_ugnot),
    activeLeaseCount: toNum(o.active_lease_count),
    leases: leases.map((l) => decodeStorageLease(l as JsonObj)),
  };
}

export function decodeStGnotAdapter(o: JsonObj): StGnotAdapterOverview {
  return {
    adapterId: toStr(o.adapter_id),
    oracleId: toStr(o.oracle_id),
    address: toStr(o.address),
    paused: toBool(o.paused),
    safeMode: toBool(o.safe_mode),
    oracleStale: toBool(o.oracle_stale),
    escrowShares: toBig(o.escrow_shares),
    sharePriceWad: toBig(o.share_price_wad),
    discountedNavUsd8: toBig(o.discounted_nav_usd8),
    haircutBps: toNum(o.haircut_bps),
    maxSafeUtilBps: toNum(o.max_safe_util_bps),
    harvestFeeBps: toNum(o.harvest_fee_bps),
    keeperBountyBps: toNum(o.keeper_bounty_bps),
    totalClaimedVaultAusd: toBig(o.total_claimed_vault_ausd),
    totalRepaidAusd: toBig(o.total_repaid_ausd),
    totalTreasuryFeesAusd: toBig(o.total_treasury_fees_ausd),
    treasuryFeeAusd: toBig(o.treasury_fee_ausd),
    totalHarvests: toBig(o.total_harvests),
  };
}

export function decodeStorageGrants(o: JsonObj): StorageGrantsOverview {
  const progs = Array.isArray(o.programs) ? o.programs : [];
  const leases = Array.isArray(o.sponsored_leases) ? o.sponsored_leases : [];
  return {
    address: toStr(o.address),
    paused: toBool(o.paused),
    platformFeeBps: toNum(o.platform_fee_bps),
    topUpSplitBps: toNum(o.topup_split_bps),
    treasuryFeeAusd: toBig(o.treasury_fee_ausd),
    totalPlatformFees: toBig(o.total_platform_fees),
    totalFundedAusd: toBig(o.total_funded_ausd),
    totalSponsoredAusd: toBig(o.total_sponsored_ausd),
    totalRevenueRouted: toBig(o.total_revenue_routed),
    totalRecoupedToDaos: toBig(o.total_recouped_to_daos),
    programs: progs.map((p) => {
      const obj = p as JsonObj;
      return {
        programId: toBig(obj.program_id),
        name: toStr(obj.name),
        sponsor: toStr(obj.sponsor),
        budgetAusd: toBig(obj.budget_ausd),
        allocatedAusd: toBig(obj.allocated_ausd),
        maxLeaseUgnot: toBig(obj.max_lease_ugnot),
        maxDepositAusd: toBig(obj.max_deposit_ausd),
        active: toBool(obj.active),
      };
    }),
    sponsoredLeases: leases.map((s) => {
      const obj = s as JsonObj;
      return {
        leaseId: toBig(obj.lease_id),
        programId: toBig(obj.program_id),
        tenant: toStr(obj.tenant),
        targetRealm: toStr(obj.target_realm),
        initialDepositAusd: toBig(obj.initial_deposit_ausd),
        recoupedAusd: toBig(obj.recouped_ausd),
        totalTopUpAusd: toBig(obj.total_topup_ausd),
        cumulativeRevenueAusd: toBig(obj.cumulative_revenue_ausd),
        creditTier: toNum(obj.credit_tier),
        active: toBool(obj.active),
      };
    }),
  };
}

export function decodeStorageRegistry(o: JsonObj): StorageRegistryOverview {
  return {
    version: toNum(o.version),
    admin: toStr(o.admin),
    activeVault: toStr(o.active_vault),
    activeBountyPolicy: toStr(o.active_bounty_policy),
    activeStGnotAdapter: toStr(o.active_stgnot_adapter),
    activeGrants: toStr(o.active_grants),
    activeBonds: toStr(o.active_bonds),
    activeShowcase: toStr(o.active_showcase),
    activeLegacyPool: toStr(o.active_legacy_pool),
  };
}

export function decodeTTLShowcase(o: JsonObj): TTLShowcaseOverview {
  return {
    address: toStr(o.address),
    paused: toBool(o.paused),
    boundLeaseId: toBig(o.bound_lease_id),
    routeFeeAusd: toBig(o.route_fee_ausd),
    useGrantsRouter: toBool(o.use_grants_router),
    totalEntries: toNum(o.total_entries),
    expiredCount: toBig(o.expired_count),
    activeCount: toBig(o.active_count),
    storedBytes: toBig(o.stored_bytes),
    oldestExpiredAt: toNum(o.oldest_expired_at),
    totalOrderWrites: toBig(o.total_order_writes),
    totalGameWrites: toBig(o.total_game_writes),
    totalCacheWrites: toBig(o.total_cache_writes),
    totalPruned: toBig(o.total_pruned),
    totalFreedBytes: toBig(o.total_freed_bytes),
    totalFeesRouted: toBig(o.total_fees_routed),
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
        : getNetworkPreset(opts.network ?? "mainnet");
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
    const safeOffset = assertSafeInt(offset, "offset", 0, 1_000_000);
    const safeLimit = assertSafeInt(limit, "limit", 1, 200);
    const res = await this.qevalJSON<{ total?: unknown; positions?: JsonObj[] }>(
      `${this.config.realms.coreV1}.ExportBorrowPositionsJSON(${quoteGno(id)}, ${safeOffset}, ${safeLimit})`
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

  get vaultRealm(): string {
    return this.config.realms.vault ?? this.config.realms.vaultV2 ?? this.config.realms.vaultV1;
  }

  get swapDeskRealm(): string | undefined {
    return this.config.realms.swapDesk ?? this.config.realms.swapDeskV3 ?? this.config.realms.swapDeskV2 ?? this.config.realms.swapDeskV1;
  }

  get routerRealm(): string | undefined {
    return this.config.realms.router ?? this.config.realms.routerV4 ?? this.config.realms.routerV3 ?? this.config.realms.routerV2 ?? this.config.realms.routerV1;
  }

  get storageVaultRealm(): string | undefined {
    return this.config.realms.storageVault ?? this.config.realms.storageVaultV3 ?? this.config.realms.storageVaultV2 ?? this.config.realms.storageVaultV1;
  }

  get stGnotAdapterRealm(): string | undefined {
    return this.config.realms.adpStgnot ?? this.config.realms.adpStgnotV3 ?? this.config.realms.adpStgnotV2 ?? this.config.realms.adpStgnotV1;
  }

  private get adpStgnotRealm(): string | undefined {
    return this.stGnotAdapterRealm;
  }

  get storageGrantsRealm(): string | undefined {
    return this.config.realms.storageGrants ?? this.config.realms.storageGrantsV3 ?? this.config.realms.storageGrantsV2 ?? this.config.realms.storageGrantsV1;
  }

  get ttlShowcaseRealm(): string | undefined {
    return this.config.realms.ttlShowcase ?? this.config.realms.ttlShowcaseV3 ?? this.config.realms.ttlShowcaseV2 ?? this.config.realms.ttlShowcaseV1;
  }

  async getVault(): Promise<VaultOverview> {
    return decodeVault(await this.qevalJSON<JsonObj>(`${this.vaultRealm}.ExportVaultJSON()`));
  }

  async getRegistry(): Promise<RegistryOverview> {
    return decodeRegistry(await this.qevalJSON<JsonObj>(`${this.config.realms.registry}.ExportRegistryJSON()`));
  }

  async getOracleAdapter(): Promise<OracleAdapterOverview> {
    return decodeOracleAdapter(await this.qevalJSON<JsonObj>(`${this.config.realms.oracleAdapter}.ExportOracleAdapterJSON()`));
  }

  async getSwapDesk(): Promise<SwapDeskOverview | null> {
    const desk = this.swapDeskRealm;
    if (!desk) return null;
    return decodeSwapDesk(await this.qevalJSON<JsonObj>(`${desk}.ExportSwapDeskJSON()`));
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

  private get ttlDemoRealm(): string | undefined {
    return this.config.realms.ttlDemo ?? this.config.realms.ttlDemoV2 ?? this.config.realms.ttlDemoV1;
  }

  private get storageRegistryRealm(): string | undefined {
    return this.config.realms.storageRegistry;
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

  async getStorageVault(): Promise<StoragePoolOverview | null> {
    const sv = this.storageVaultRealm;
    if (!sv) return null;
    return decodeStoragePool(await this.qevalJSON<JsonObj>(`${sv}.ExportStoragePoolJSON()`));
  }

  async getStorageLeases(offset = 0, limit = 50): Promise<{ total: number; leases: StorageLeaseView[] }> {
    const sv = this.storageVaultRealm;
    if (!sv) return { total: 0, leases: [] };
    const safeOffset = assertSafeInt(offset, "offset", 0, 1_000_000);
    const safeLimit = assertSafeInt(limit, "limit", 1, 100);
    const res = await this.qevalJSON<{ total?: unknown; leases?: JsonObj[] }>(
      `${sv}.ExportLeasesJSON(${safeOffset}, ${safeLimit})`
    );
    return {
      total: toNum(res.total),
      leases: (Array.isArray(res.leases) ? res.leases : []).map(decodeStorageLease),
    };
  }

  async getStorageVaultLender(user: string): Promise<StorageLenderView | null> {
    const sv = this.storageVaultRealm;
    if (!sv) return null;
    const addr = assertAddress(user, "user");
    return decodeStorageLender(await this.qevalJSON<JsonObj>(`${sv}.ExportLenderJSON(${quoteGno(addr)})`));
  }

  async getStorageVaultInvariant(): Promise<InvariantResult | null> {
    const sv = this.storageVaultRealm;
    if (!sv) return null;
    const raw = await this.qevalRaw(`${sv}.CheckInvariants()`);
    const err = qevalError(raw);
    return { ok: err === null, error: err ?? "" };
  }

  async getStGnotAdapter(): Promise<StGnotAdapterOverview | null> {
    const adp = this.adpStgnotRealm;
    if (!adp) return null;
    return decodeStGnotAdapter(await this.qevalJSON<JsonObj>(`${adp}.ExportStGnotAdapterJSON()`));
  }

  async getStGnotBalance(owner: string): Promise<bigint> {
    const sv = this.storageVaultRealm;
    if (!sv) return 0n;
    const addr = assertAddress(owner, "owner");
    const raw = await this.qevalRaw(`${sv}.BalanceOfShares(${quoteGno(addr)})`);
    const v = raw.match(/\((-?\d+)\s+uint64\)/)?.[1];
    const bal = v ? BigInt(v) : 0n;
    if (bal < 0n) throw new Error("negative stGNOT balance returned");
    return bal;
  }

  async getStGnotPendingYield(user: string): Promise<bigint> {
    const adp = this.adpStgnotRealm;
    if (!adp) return 0n;
    const addr = assertAddress(user, "user");
    const raw = await this.qevalRaw(`${adp}.PendingYieldAusd(${quoteGno(addr)})`);
    const v = raw.match(/\((-?\d+)\s+uint64\)/)?.[1];
    return v ? BigInt(v) : 0n;
  }

  async getStorageGrants(offset = 0, limit = 100): Promise<StorageGrantsOverview | null> {
    const gr = this.storageGrantsRealm;
    if (!gr) return null;
    const off = assertSafeInt(offset, "offset", 0, 10_000);
    const lim = assertSafeInt(limit, "limit", 1, 200);
    return decodeStorageGrants(await this.qevalJSON<JsonObj>(`${gr}.ExportGrantsJSON(${off}, ${lim})`));
  }

  async getStorageRegistry(): Promise<StorageRegistryOverview | null> {
    const reg = this.storageRegistryRealm;
    if (!reg) return null;
    return decodeStorageRegistry(await this.qevalJSON<JsonObj>(`${reg}.ExportStorageRegistryJSON()`));
  }

  async getTTLShowcase(): Promise<TTLShowcaseOverview | null> {
    const sc = this.ttlShowcaseRealm;
    if (!sc) return null;
    return decodeTTLShowcase(await this.qevalJSON<JsonObj>(`${sc}.ExportShowcaseJSON()`));
  }

  async getPoRSnapshot(): Promise<PoRSnapshot> {
    const raw = await this.qevalRaw(`${this.config.realms.porV2}.ExportPoRJSON()`);
    return parsePoRExportJSON(qevalString(raw));
  }

  async checkInvariants(): Promise<{ core: InvariantResult; vault: InvariantResult }> {
    const [coreRaw, vaultRaw] = await Promise.all([
      this.qevalRaw(`${this.config.realms.coreV1}.CheckInvariants()`),
      this.qevalRaw(`${this.vaultRealm}.CheckInvariants()`),
    ]);
    const cErr = qevalError(coreRaw);
    const vErr = qevalError(vaultRaw);
    return {
      core: { ok: cErr === null, error: cErr ?? "" },
      vault: { ok: vErr === null, error: vErr ?? "" },
    };
  }

  async getTokenBalance(tokenRealm: string, owner: string): Promise<bigint> {
    const realm = assertPkgPath(tokenRealm, "tokenRealm");
    const addr = assertAddress(owner, "owner");
    const raw = await this.qevalRaw(`${realm}.BalanceOf(${quoteGno(addr)})`);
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
      if (tokenKey.toLowerCase().startsWith("stgnot")) {
        const sv = this.storageVaultRealm;
        const adpStgnot = this.adpStgnotRealm;
        if (!sv || !adpStgnot) throw new Error("storageVault and adpStgnot realms must be configured for stgnot");
        const effectiveSpender = spenderRealm === this.config.realms.coreV1 ? adpStgnot : spenderRealm;
        return {
          pre: [this.call(caller, sv, "ApproveShares", [derivePkgAddress(effectiveSpender), amount.toString()])],
          send: "",
        };
      }
      const lpVault = this.config.realms.perpLpVault;
      if (!lpVault) throw new Error("perpLpVault realm is not configured for AssetCustomAdapter");
      // core_v1 pulls sALP/ALP through adpPerpLp (which calls lp_vault.SeniorTransferFrom/TransferFrom).
      const effectiveSpender =
        spenderRealm === this.config.realms.coreV1
          ? (this.config.realms.adpPerpLp ?? this.config.realms.adpPerpLpV2 ?? spenderRealm)
          : spenderRealm;
      const fn = tokenKey.toLowerCase().startsWith("salp") ? "SeniorApprove" : "Approve";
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
    let aux = (p.auxData ?? "").trim();
    if (aux !== "" && aux !== `behalf:${onBehalf}`) {
      throw new Error(`invalid auxData: expected "" or "behalf:${onBehalf}"`);
    }
    const isStGnot =
      p.market.collAsset.toLowerCase().startsWith("stgnot") ||
      p.market.collTokenKey.toLowerCase().startsWith("stgnot");
    if (isStGnot && onBehalf !== caller && aux === "") {
      aux = `behalf:${onBehalf}`;
    }
    const { pre, send } = this.pullMessagesForAsset(caller, p.market.collKind, p.market.collTokenKey, this.config.realms.coreV1, amount);
    return this.manifest(
      `Deposit ${p.market.collAsset} collateral`,
      [...pre, this.call(caller, this.config.realms.coreV1, "SupplyCollateral", [mId, amount.toString(), onBehalf, aux], send)],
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
    const vRealm = this.vaultRealm;
    return this.manifest(
      "Deposit to Prime aUSD Vault",
      [
        this.approve(caller, this.config.realms.ausd, vRealm, assets),
        this.call(caller, vRealm, "Deposit", [assets.toString(), minSh.toString(), receiver]),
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
      [this.call(caller, this.vaultRealm, "Withdraw", [assets.toString(), shares.toString(), owner, receiver])],
      GAS_PRESETS.vaultWithdraw
    );
  }

  buildTestnetFaucetTx(p: { caller: string; tokenRealm: string }): TxManifest {
    const caller = assertAddress(p.caller, "caller");
    const tokenRealm = assertPkgPath(p.tokenRealm ?? "", "tokenRealm");
    return this.manifest("Testnet Faucet", [this.call(caller, tokenRealm, "Faucet", [])], GAS_PRESETS.faucet);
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
    if (!isLeverageSupportedMarket(p.market)) {
      throw new Error(`leverage looping is not supported for ${p.market.collAsset} (${p.market.marketId})`);
    }
    const router = this.routerRealm;
    if (!router) throw new Error("router realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const userColl = toU64(p.userCollAmt, "userCollAmt");
    const flashAusd = toU64(p.flashAusdAmt, "flashAusdAmt");
    if (flashAusd === 0n) throw new RangeError("flashAusdAmt must be > 0");
    const minColl = toU64(p.minCollSwapped ?? 0n, "minCollSwapped");
    if (minColl === 0n) throw new RangeError("minCollSwapped must be > 0");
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
    market?: Pick<MarketOverview, "collKind" | "collAsset" | "collTokenKey">;
    collToSwap: Amount;
    repayShares: Amount;
    minAusdOut?: Amount;
    packedObs: string;
  }): TxManifest {
    if (p.market && !isLeverageSupportedMarket(p.market)) {
      throw new Error(`deleverage unwind is not supported for ${p.market.collAsset}`);
    }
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
    const maxItems = assertSafeInt(p.maxItems ?? 25, "maxItems", 1, 100);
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
    const ttlSec = assertSafeInt(p.ttlSec, "ttlSec", 60, 365 * 86_400);
    const defaultFee = demo.endsWith("_v1") ? 0n : 200_000n;
    const fee = toU64(p.postFeeAusd ?? defaultFee, "postFeeAusd");
    const msgs: AdenaMessage[] = [];
    if (fee > 0n) {
      msgs.push(this.approve(caller, this.config.realms.ausd, demo, fee));
    }
    msgs.push(this.call(caller, demo, "PostEphemeral", [cat, title, payload, String(ttlSec)]));
    return this.manifest("Post Expiring Record (TTL)", msgs, GAS_PRESETS.postEphemeral);
  }

  // ---------------- Modular 4-Layer Storage Suite Builders (storage_vault_v1, adp_stgnot_v1, storage_grants_v1, ttl_showcase_v1) ----------------

  buildVaultDepositGnotTx(p: { caller: string; ugnotAmount: Amount }): TxManifest {
    const sv = this.storageVaultRealm;
    if (!sv) throw new Error("storageVaultV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const amt = toU64(p.ugnotAmount, "ugnotAmount");
    if (amt === 0n) throw new RangeError("ugnotAmount must be > 0");
    return this.manifest(
      "Mint stGNOT Storage Shares",
      [this.call(caller, sv, "DepositGnot", [], `${amt}ugnot`)],
      GAS_PRESETS.storageDeposit
    );
  }

  buildVaultWithdrawGnotTx(p: { caller: string; assets?: Amount; shares?: Amount }): TxManifest {
    const sv = this.storageVaultRealm;
    if (!sv) throw new Error("storageVaultV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const assets = toU64(p.assets ?? 0n, "assets");
    const shares = toU64(p.shares ?? 0n, "shares");
    if ((assets === 0n) === (shares === 0n)) throw new RangeError("specify exactly one of assets or shares > 0");
    return this.manifest(
      "Redeem stGNOT for GNOT",
      [this.call(caller, sv, "WithdrawGnot", [assets.toString(), shares.toString()])],
      GAS_PRESETS.storageWithdraw
    );
  }

  buildVaultClaimYieldTx(p: { caller: string }): TxManifest {
    const sv = this.storageVaultRealm;
    if (!sv) throw new Error("storageVaultV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    return this.manifest(
      "Claim Storage Vault Yield (aUSD)",
      [this.call(caller, sv, "ClaimYield", [])],
      GAS_PRESETS.storageClaimYield
    );
  }

  buildVaultTransferSharesTx(p: { caller: string; to: string; shares: Amount }): TxManifest {
    const sv = this.storageVaultRealm;
    if (!sv) throw new Error("storageVaultV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const to = assertAddress(p.to, "to");
    const shares = toU64(p.shares, "shares");
    if (shares === 0n) throw new RangeError("shares must be > 0");
    return this.manifest(
      "Transfer stGNOT Shares",
      [this.call(caller, sv, "TransferShares", [to, shares.toString()])],
      GAS_PRESETS.storageWithdraw
    );
  }

  buildVaultOpenLeaseTx(p: {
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
    const sv = this.storageVaultRealm;
    if (!sv) throw new Error("storageVaultV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const sponsor = assertAddress(p.sponsorAddr, "sponsorAddr");
    const label = assertCleanText(p.label, "label", 64, false);
    const targetRealmPath = assertPkgPath(p.targetRealmPath ?? "", "targetRealmPath", true);
    const leasedUgnot = toU64(p.leasedUgnot, "leasedUgnot");
    const ausdDeposit = toU64(p.ausdDeposit, "ausdDeposit");
    if (leasedUgnot < 100_000n || ausdDeposit === 0n) {
      throw new RangeError("leasedUgnot must be >= 100000 and ausdDeposit > 0");
    }
    const bountyItem = toU64(p.bountyPerItemAusd ?? 200_000n, "bountyPerItemAusd");
    const maxBounty = toU64(p.maxBountySweepAusd ?? 3_000_000n, "maxBountySweepAusd");
    return this.manifest(
      `Open Storage Lease (${label})`,
      [
        this.approve(caller, this.config.realms.ausd, sv, ausdDeposit),
        this.call(caller, sv, "OpenLease", [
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

  buildVaultTopUpRentTx(p: { caller: string; leaseId: Amount; ausdAmount: Amount }): TxManifest {
    const sv = this.storageVaultRealm;
    if (!sv) throw new Error("storageVaultV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    const amt = toU64(p.ausdAmount, "ausdAmount");
    if (amt === 0n) throw new RangeError("ausdAmount must be > 0");
    return this.manifest(
      `Top-Up Vault Lease #${leaseId}`,
      [
        this.approve(caller, this.config.realms.ausd, sv, amt),
        this.call(caller, sv, "TopUpRentAusd", [leaseId.toString(), amt.toString()]),
      ],
      GAS_PRESETS.storageTopUp
    );
  }

  buildVaultRepayGnotTx(p: { caller: string; leaseId: Amount; ugnotAmount: Amount }): TxManifest {
    const sv = this.storageVaultRealm;
    if (!sv) throw new Error("storageVaultV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    const amt = toU64(p.ugnotAmount, "ugnotAmount");
    if (amt === 0n) throw new RangeError("ugnotAmount must be > 0");
    return this.manifest(
      `Repay Storage GNOT #${leaseId}`,
      [this.call(caller, sv, "RepayStorageGnot", [leaseId.toString()], `${amt}ugnot`)],
      GAS_PRESETS.storageRepay
    );
  }

  buildVaultCloseLeaseTx(p: { caller: string; leaseId: Amount }): TxManifest {
    const sv = this.storageVaultRealm;
    if (!sv) throw new Error("storageVaultV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    return this.manifest(
      `Close Storage Lease #${leaseId}`,
      [this.call(caller, sv, "CloseLease", [leaseId.toString()])],
      GAS_PRESETS.storageWithdraw
    );
  }

  buildVaultSweepLeaseTx(p: {
    caller: string;
    leaseId: Amount;
    maxItems?: number;
    minBountyAusd?: Amount;
    packedObs?: string;
  }): TxManifest {
    const sv = this.storageVaultRealm;
    if (!sv) throw new Error("storageVaultV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    const maxItems = assertSafeInt(p.maxItems ?? 25, "maxItems", 1, 100);
    const minBounty = toU64(p.minBountyAusd ?? 0n, "minBountyAusd");
    return this.manifest(
      `Dutch-Auction Sweep #${leaseId}`,
      [this.call(caller, sv, "SweepLease", [leaseId.toString(), String(maxItems), minBounty.toString(), assertPackedObs(p.packedObs)])],
      GAS_PRESETS.storageSweep
    );
  }

  buildStGnotHarvestRepayTx(p: { caller: string; marketId: string; borrower?: string }): TxManifest {
    const adp = this.adpStgnotRealm;
    if (!adp) throw new Error("adpStgnotV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const borrower = assertAddress(p.borrower ?? caller, "borrower");
    const mId = assertSafeId(p.marketId, "marketId");
    return this.manifest(
      "Harvest stGNOT Yield & Repay Debt",
      [this.call(caller, adp, "HarvestAndRepay", [mId, borrower])],
      GAS_PRESETS.harvestRepay
    );
  }

  buildStGnotClaimYieldTx(p: { caller: string; marketId?: string }): TxManifest {
    const adp = this.adpStgnotRealm;
    if (!adp) throw new Error("adpStgnotV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const mId = p.marketId ? assertSafeId(p.marketId, "marketId") : "";
    return this.manifest(
      "Claim Collateral Yield (aUSD)",
      [this.call(caller, adp, "ClaimCollateralYield", [mId])],
      GAS_PRESETS.storageClaimYield
    );
  }

  buildCreateGrantProgramTx(p: {
    caller: string;
    name: string;
    maxLeaseUgnot: Amount;
    maxDepositAusd: Amount;
  }): TxManifest {
    const gr = this.storageGrantsRealm;
    if (!gr) throw new Error("storageGrantsV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const name = assertCleanText(p.name, "name", 64, false);
    const maxLease = toU64(p.maxLeaseUgnot, "maxLeaseUgnot");
    const maxDep = toU64(p.maxDepositAusd, "maxDepositAusd");
    return this.manifest(
      `Create Grant Program (${name})`,
      [this.call(caller, gr, "CreateGrantProgram", [name, maxLease.toString(), maxDep.toString()])],
      GAS_PRESETS.storageTopUp
    );
  }

  buildFundGrantProgramTx(p: { caller: string; programId: Amount; amountAusd: Amount }): TxManifest {
    const gr = this.storageGrantsRealm;
    if (!gr) throw new Error("storageGrantsV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const pid = toU64(p.programId, "programId");
    const amt = toU64(p.amountAusd, "amountAusd");
    if (amt === 0n) throw new RangeError("amountAusd must be > 0");
    return this.manifest(
      `Fund Grant Program #${pid}`,
      [
        this.approve(caller, this.config.realms.ausd, gr, amt),
        this.call(caller, gr, "FundGrantProgram", [pid.toString(), amt.toString()]),
      ],
      GAS_PRESETS.storageTopUp
    );
  }

  buildWithdrawGrantTx(p: { caller: string; programId: Amount; amountAusd: Amount; to?: string }): TxManifest {
    const gr = this.storageGrantsRealm;
    if (!gr) throw new Error("storageGrantsV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const pid = toU64(p.programId, "programId");
    const amt = toU64(p.amountAusd, "amountAusd");
    const to = assertAddress(p.to ?? caller, "to");
    return this.manifest(
      `Withdraw Grant Budget #${pid}`,
      [this.call(caller, gr, "WithdrawUnallocatedGrant", [pid.toString(), amt.toString(), to])],
      GAS_PRESETS.storageWithdraw
    );
  }

  buildSponsorRealmLeaseTx(p: {
    caller: string;
    programId: Amount;
    label: string;
    targetRealmPath?: string;
    tenant: string;
    sponsorAddr?: string;
    leasedUgnot: Amount;
    initialDepositAusd: Amount;
    baseBountyAusd?: Amount;
    maxBountyAusd?: Amount;
    maxSweepAusd?: Amount;
    packedObs?: string;
  }): TxManifest {
    const gr = this.storageGrantsRealm;
    if (!gr) throw new Error("storageGrantsV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const pid = toU64(p.programId, "programId");
    const label = assertCleanText(p.label, "label", 64, false);
    const targetRealmPath = assertPkgPath(p.targetRealmPath ?? "", "targetRealmPath", true);
    const tenant = assertAddress(p.tenant, "tenant");
    const sponsor = assertAddress(p.sponsorAddr ?? caller, "sponsorAddr");
    const leasedUgnot = toU64(p.leasedUgnot, "leasedUgnot");
    const initDep = toU64(p.initialDepositAusd, "initialDepositAusd");
    const baseBounty = toU64(p.baseBountyAusd ?? 200_000n, "baseBountyAusd");
    const maxBounty = toU64(p.maxBountyAusd ?? 1_000_000n, "maxBountyAusd");
    const maxSweep = toU64(p.maxSweepAusd ?? 3_000_000n, "maxSweepAusd");
    return this.manifest(
      `Sponsor Zero-Upfront Lease (${label})`,
      [
        this.call(caller, gr, "SponsorRealmLease", [
          pid.toString(),
          label,
          targetRealmPath,
          tenant,
          sponsor,
          leasedUgnot.toString(),
          initDep.toString(),
          baseBounty.toString(),
          maxBounty.toString(),
          maxSweep.toString(),
          assertPackedObs(p.packedObs),
        ]),
      ],
      GAS_PRESETS.storageOpenLease
    );
  }

  buildRouteProtocolRevenueTx(p: { caller: string; leaseId: Amount; amountAusd: Amount }): TxManifest {
    const gr = this.storageGrantsRealm;
    if (!gr) throw new Error("storageGrantsV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    const amt = toU64(p.amountAusd, "amountAusd");
    if (amt === 0n) throw new RangeError("amountAusd must be > 0");
    return this.manifest(
      `Route Protocol Revenue #${leaseId}`,
      [
        this.approve(caller, this.config.realms.ausd, gr, amt),
        this.call(caller, gr, "RouteProtocolRevenue", [leaseId.toString(), amt.toString()]),
      ],
      GAS_PRESETS.storageTopUp
    );
  }

  buildCloseSponsoredLeaseTx(p: { caller: string; leaseId: Amount }): TxManifest {
    const gr = this.storageGrantsRealm;
    if (!gr) throw new Error("storageGrantsV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const leaseId = toU64(p.leaseId, "leaseId");
    return this.manifest(
      `Close Sponsored Lease #${leaseId}`,
      [this.call(caller, gr, "CloseSponsoredLease", [leaseId.toString()])],
      GAS_PRESETS.storageWithdraw
    );
  }

  private buildShowcaseWriteTx(
    fn: "PlaceTempOrder" | "OpenGameSession" | "CacheOracleSnapshot",
    title: string,
    p: { caller: string; itemId: string; payload: string; ttlSec: number; feeAusd?: Amount }
  ): TxManifest {
    const sc = this.ttlShowcaseRealm;
    if (!sc) throw new Error("ttlShowcaseV1 realm is not configured");
    const caller = assertAddress(p.caller, "caller");
    const itemId = assertCleanText(p.itemId, "itemId", 64, false);
    const payload = assertCleanText(p.payload, "payload", 2048, false);
    const ttlSec = assertSafeInt(p.ttlSec, "ttlSec", 60, 365 * 86_400);
    const fee = toU64(p.feeAusd ?? 0n, "feeAusd");
    const msgs: AdenaMessage[] = [];
    if (fee > 0n) {
      msgs.push(this.approve(caller, this.config.realms.ausd, sc, fee));
    }
    msgs.push(this.call(caller, sc, fn, [itemId, payload, String(ttlSec)]));
    return this.manifest(title, msgs, GAS_PRESETS.postEphemeral);
  }

  buildShowcasePlaceOrderTx(p: { caller: string; orderId: string; payload: string; ttlSec: number; feeAusd?: Amount }): TxManifest {
    return this.buildShowcaseWriteTx("PlaceTempOrder", "Post Ephemeral Orderbook Item", {
      caller: p.caller,
      itemId: p.orderId,
      payload: p.payload,
      ttlSec: p.ttlSec,
      feeAusd: p.feeAusd,
    });
  }

  buildShowcaseGameSessionTx(p: { caller: string; sessionId: string; payload: string; ttlSec: number; feeAusd?: Amount }): TxManifest {
    return this.buildShowcaseWriteTx("OpenGameSession", "Open Ephemeral Game Session", {
      caller: p.caller,
      itemId: p.sessionId,
      payload: p.payload,
      ttlSec: p.ttlSec,
      feeAusd: p.feeAusd,
    });
  }

  buildShowcaseCacheOracleTx(p: { caller: string; cacheKey: string; payload: string; ttlSec: number; feeAusd?: Amount }): TxManifest {
    return this.buildShowcaseWriteTx("CacheOracleSnapshot", "Cache Ephemeral Oracle Snapshot", {
      caller: p.caller,
      itemId: p.cacheKey,
      payload: p.payload,
      ttlSec: p.ttlSec,
      feeAusd: p.feeAusd,
    });
  }

  private resolveOracleFeedId(feedId: string): string {
    if (feedId === "STGNOT/USD") {
      return "GNOT/USD";
    }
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
  if (!Number.isSafeInteger(manifest.gasFee) || manifest.gasFee < 0 || manifest.gasFee > 100_000_000) {
    throw new Error(`invalid gasFee in manifest: ${manifest.gasFee}`);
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
    if (m.value.send && !/^[0-9]+[a-z][a-z0-9/:._\-]*$/.test(m.value.send)) {
      throw new Error(`invalid manifest send coins: ${m.value.send}`);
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
