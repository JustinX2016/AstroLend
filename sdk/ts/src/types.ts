export type NetworkId = "mainnet" | "onyx" | "local";
export type OracleVersion = "v2" | "v3";
export type AssetKind = 0 | 1 | 2; // 0 = NativeUgnot, 1 = GRC20, 2 = CustomAdapter
export type Amount = bigint | number | string;

export interface AstroLendRealms {
  coreV1: string;
  irmAdaptive: string;
  oracleAdapter: string;
  oracleAdapterV3?: string;
  registry: string;
  vaultV1: string;
  vault?: string;
  vaultV2?: string;
  vaultLegacyV1?: string;
  oracleV2: string;
  oracleV3?: string;
  porV2: string;
  ausd: string;
  mockWeth?: string;
  mockIbcUsdc?: string;
  adpPerpLp?: string;
  adpPerpLpV2?: string;
  adpAstroLock?: string;
  adpAstroLockV2?: string;
  adpAstroLockV1?: string;
  storagePool?: string;
  storagePoolV2?: string;
  storagePoolV1?: string;
  swapDeskV1?: string;
  swapDesk?: string;
  swapDeskV2?: string;
  swapDeskV3?: string;
  swapDeskLegacyV1?: string;
  router?: string;
  routerV4?: string;
  routerV3?: string;
  routerV2?: string;
  routerV1?: string;
  ttlDemo?: string;
  ttlDemoV2?: string;
  ttlDemoV1?: string;
  bountyDutchV2?: string;
  bountyDutchV1?: string;
  storageVault?: string;
  storageVaultV3?: string;
  storageVaultV2?: string;
  storageVaultV1?: string;
  adpStgnot?: string;
  adpStgnotV3?: string;
  adpStgnotV2?: string;
  adpStgnotV1?: string;
  storageGrants?: string;
  storageGrantsV3?: string;
  storageGrantsV2?: string;
  storageGrantsV1?: string;
  storageRegistry?: string;
  ttlShowcase?: string;
  ttlShowcaseV3?: string;
  ttlShowcaseV2?: string;
  ttlShowcaseV1?: string;
  perpLpVault?: string;
  perpEngine?: string;
  astrolock?: string;
  astroswap?: string;
}

export interface TokenConfig {
  id: string;
  symbol: string;
  name: string;
  decimals: number;
  kind: AssetKind;
  realmPath: string;
  registryKey: string;
  porReserveId?: string;
  oracleFeedId: string;
}

export interface AstroLendNetworkConfig {
  id: NetworkId;
  label: string;
  chainId: string;
  rpcUrl: string;
  gnowebUrl: string;
  oraclePullUrl: string;
  oraclePorUrl: string;
  oracleVersion?: OracleVersion;
  indexerUrl?: string;
  solvencyUrl?: string;
  namespace: string;
  prefix: string;
  ausdPrefix: string;
  perpPrefix?: string;
  realms: AstroLendRealms;
  tokens: Record<string, TokenConfig>;
}

export interface DeploymentManifest {
  chainId?: string;
  rpcUrl?: string;
  gnowebUrl?: string;
  namespace?: string;
  prefix?: string;
  ausdPrefix?: string;
  ausdSymbol?: string;
  ausdName?: string;
  perpPrefix?: string;
  oracleNamespace?: string;
  oracleVersion?: OracleVersion;
  perpNamespace?: string;
  lockNamespace?: string;
  submissionStatus?: string;
  deployedAtUtc?: string;
  realms?: Partial<AstroLendRealms>;
  addresses?: Record<string, string>;
  registryKeys?: Record<string, string>;
}

export interface MarketOverview {
  marketId: string;
  loanKind: AssetKind;
  loanAsset: string;
  loanTokenKey: string;
  loanDecimals: number;
  collKind: AssetKind;
  collAsset: string;
  collTokenKey: string;
  collDecimals: number;
  oracleId: string;
  irmId: string;
  collFeedId: string;
  loanFeedId: string;
  collPorReserveId: string;
  loanPorReserveId: string;
  lltvBps: number;
  totalSupplyAssets: bigint;
  totalSupplyShares: bigint;
  totalBorrowAssets: bigint;
  totalBorrowShares: bigint;
  insuranceReserve: bigint;
  protocolFeeAssets: bigint;
  supplyCap: bigint;
  borrowCap: bigint;
  feeBps: number;
  borrowRatePerSecWad: bigint;
  borrowPaused: boolean;
  supplyPaused: boolean;
  liquidationPaused: boolean;
  lastUpdate: number;
}

export interface PositionView {
  marketId: string;
  user: string;
  supplyShares: bigint;
  borrowShares: bigint;
  collateral: bigint;
}

export interface BorrowPositionRow {
  user: string;
  supplyShares: bigint;
  borrowShares: bigint;
  collateral: bigint;
}

export interface VaultAllocationView {
  key: string;
  coreId: string;
  marketId: string;
  capAssets: bigint;
  allocatedAssets: bigint;
  enabled: boolean;
}

export interface PendingUint64View {
  pending: boolean;
  value: bigint;
  validAt: number;
}

export interface PendingCapView {
  key: string;
  coreId: string;
  marketId: string;
  capAssets: bigint;
  validAt: number;
}

export interface VaultOverview {
  name: string;
  symbol: string;
  vaultAddress: string;
  registryKey: string;
  loanTokenKey: string;
  paused: boolean;
  owner: string;
  curator: string;
  allocator: string;
  guardian: string;
  totalSupply: bigint;
  totalAssets: bigint;
  idleAssets: bigint;
  mgmtFeeBps: number;
  perfFeeBps: number;
  timelockSec: number;
  marketsCount: number;
  supplyQueue: string[];
  withdrawQueue: string[];
  allocations: VaultAllocationView[];
  pendingTimelock: PendingUint64View;
  pendingMgmtFee: PendingUint64View;
  pendingPerfFee: PendingUint64View;
  pendingCaps: PendingCapView[];
}

export interface RegistryMarketEntry {
  marketId: string;
  label: string;
  corePath: string;
  vaultPath: string;
  riskTier: string;
  verified: boolean;
}

export interface RegistryOverview {
  activeCore: string;
  activeVault: string;
  markets: RegistryMarketEntry[];
}

export interface OracleFeedPolicyView {
  feedId: string;
  maxAgeSec: number;
  safeModeStaleSec: number;
  fixedUsd8: bigint;
  depegGuardFeedId: string;
  minDepegGuard8: bigint;
  latestPriceUsd8: bigint;
  isSafeMode: boolean;
}

export interface OracleAdapterOverview {
  oracleVersion?: OracleVersion;
  paused: boolean;
  oracleV2Paused: boolean;
  oracleV3Paused?: boolean;
  feeds: OracleFeedPolicyView[];
}

export interface SwapDeskAssetView {
  assetId: string;
  kind: AssetKind;
  feedId: string;
  oracleSource: string;
  spreadBps: number;
  inventory: bigint;
  enabled: boolean;
}

export interface SwapDeskOverview {
  paused: boolean;
  address: string;
  ausdInventory: bigint;
  ugnotInventory: bigint;
  assets: SwapDeskAssetView[];
}

export interface PledgedLockView {
  lockId: bigint;
  poolKey: string;
  tokenId: string;
  liquidity: bigint;
  depositor: string;
  shares: bigint;
  harvestCount: bigint;
  totalRepaidAusd: bigint;
}

export interface AstroLockAdapterOverview {
  paused: boolean;
  address: string;
  boundMarketId: string;
  allpNavUsd8: bigint;
  allpValid: boolean;
  safeMode: boolean;
  totalSupply: bigint;
  buyoutPoolAusd?: bigint;
  buyoutPoolShares?: bigint;
  activeLockCount: number;
  harvestFeeBps: number;
  keeperBountyBps: number;
  totalRepaidAusd: bigint;
  totalHarvests: bigint;
  locks: PledgedLockView[];
}

export interface StorageLeaseView {
  leaseId: bigint;
  tenant: string;
  sponsor: string;
  refundRecipient?: string;
  isSponsored?: boolean;
  label: string;
  targetRealmPath: string;
  leasedUgnot: bigint;
  leasedBytes: bigint;
  ausdBalance: bigint;
  healthBps: number;
  bountyPerItemAusd: bigint;
  maxBountyPerItemAusd?: bigint;
  liveBountyPerItemAusd?: bigint;
  maxBountySweepAusd: bigint;
  totalRentPaidAusd: bigint;
  totalOriginationFeeAusd?: bigint;
  totalPruned: bigint;
  totalFreedBytes: bigint;
  totalBountyPaidAusd: bigint;
  hasPrunable: boolean;
  expiredCount: bigint;
  oldestExpiredAt?: number;
  createdAt: number;
  lastRentAccrual: number;
  active: boolean;
}

export interface StoragePoolOverview {
  address: string;
  paused: boolean;
  ausdTokenKey: string;
  bountyPolicyId?: string;
  storagePriceUgnot: bigint;
  totalGnotAssets: bigint;
  totalLeasedGnot: bigint;
  idleUgnot: bigint;
  totalShares: bigint;
  sharePriceWad?: bigint;
  utilizationBps: number;
  rentAprBps: number;
  minCollRatioBps: number;
  liqRatioBps: number;
  originationFeeBps?: number;
  protocolFeeBps: number;
  sweeperProtoFeeBps?: number;
  insuranceReserveBps?: number;
  totalTenantAusd: bigint;
  totalUnclaimedYieldAusd: bigint;
  yieldStreamRemainingAusd?: bigint;
  treasuryFeeAusd: bigint;
  insuranceReserveAusd?: bigint;
  totalRentCollectedAusd: bigint;
  totalOriginationFeesAusd?: bigint;
  totalSweeperFeesAusd?: bigint;
  totalBountiesPaidAusd: bigint;
  totalPrunedItems: bigint;
  totalFreedBytes: bigint;
  totalBadDebtUgnot?: bigint;
  activeLeaseCount: number;
  leases: StorageLeaseView[];
}

export interface StGnotAdapterOverview {
  adapterId: string;
  oracleId: string;
  address: string;
  paused: boolean;
  safeMode: boolean;
  oracleStale: boolean;
  escrowShares: bigint;
  sharePriceWad: bigint;
  discountedNavUsd8: bigint;
  haircutBps: number;
  maxSafeUtilBps: number;
  harvestFeeBps: number;
  keeperBountyBps: number;
  totalClaimedVaultAusd: bigint;
  totalRepaidAusd: bigint;
  totalTreasuryFeesAusd: bigint;
  treasuryFeeAusd: bigint;
  totalHarvests: bigint;
}

export interface GrantProgramView {
  programId: bigint;
  name: string;
  sponsor: string;
  budgetAusd: bigint;
  allocatedAusd: bigint;
  maxLeaseUgnot: bigint;
  maxDepositAusd: bigint;
  active: boolean;
}

export interface SponsoredLeaseView {
  leaseId: bigint;
  programId: bigint;
  tenant: string;
  targetRealm: string;
  initialDepositAusd: bigint;
  recoupedAusd: bigint;
  totalTopUpAusd: bigint;
  cumulativeRevenueAusd: bigint;
  creditTier: number;
  active: boolean;
}

export interface StorageGrantsOverview {
  address: string;
  paused: boolean;
  platformFeeBps: number;
  topUpSplitBps: number;
  treasuryFeeAusd: bigint;
  totalPlatformFees: bigint;
  totalFundedAusd: bigint;
  totalSponsoredAusd: bigint;
  totalRevenueRouted: bigint;
  totalRecoupedToDaos: bigint;
  programs: GrantProgramView[];
  sponsoredLeases: SponsoredLeaseView[];
}

export interface StorageRegistryOverview {
  version: number;
  admin: string;
  activeVault: string;
  activeBountyPolicy: string;
  activeStGnotAdapter: string;
  activeGrants: string;
  activeBonds: string;
  activeShowcase: string;
  activeLegacyPool: string;
}

export interface TTLShowcaseOverview {
  address: string;
  paused: boolean;
  boundLeaseId: bigint;
  routeFeeAusd: bigint;
  useGrantsRouter: boolean;
  totalEntries: number;
  expiredCount: bigint;
  activeCount: bigint;
  storedBytes: bigint;
  oldestExpiredAt: number;
  totalOrderWrites: bigint;
  totalGameWrites: bigint;
  totalCacheWrites: bigint;
  totalPruned: bigint;
  totalFreedBytes: bigint;
  totalFeesRouted: bigint;
}

export interface StorageLenderView {
  user: string;
  shares: bigint;
  gnotValue: bigint;
  pendingYieldAusd: bigint;
}

export interface TTLBoardEntryView {
  key: string;
  owner: string;
  payload: string;
  createdAt: number;
  expiresAt: number;
  estBytes: bigint;
  expired: boolean;
}

export interface TTLBoardOverview {
  address: string;
  boundLeaseId: bigint;
  postFeeAusd?: bigint;
  totalFeesAusd?: bigint;
  totalEntries: bigint;
  activeEntries: bigint;
  expiredEntries: bigint;
  expiredCapped?: boolean;
  storedBytes: bigint;
  totalPruned: bigint;
  totalFreedBytes: bigint;
  entries: TTLBoardEntryView[];
}

export interface InvariantResult {
  ok: boolean;
  error: string;
}

// ---------------- AstroOracle & PoR ----------------

export interface PriceBundle {
  feed_id: string;
  decimals: number;
  median_price: number;
  median_timestamp: number;
  signer_count: number;
  threshold?: number;
  quorum_met: boolean;
  packed_observations: string;
}

export interface AllPricesResponse {
  chain_id?: string;
  realm_path?: string;
  feeds: PriceBundle[];
}

export interface V3FeedLeaf {
  feed_id: number;
  feed_name: string;
  price: number;
  decimals: number;
  flags: number;
}

export interface PullV3Response {
  chain_id?: string;
  realm_path?: string;
  committee_epoch: number;
  timestamp: number;
  merkle_root_hex: string;
  signer_count: number;
  threshold?: number;
  feed: V3FeedLeaf;
  pull_base64: string;
}

export interface BatchV3Response {
  chain_id?: string;
  realm_path?: string;
  committee_epoch: number;
  timestamp: number;
  merkle_root_hex: string;
  signer_count: number;
  threshold?: number;
  feeds: V3FeedLeaf[];
  batch_base64: string;
}

export interface PullOptions {
  version?: OracleVersion;
  fresh?: boolean;
  maxAgeSec?: number;
  minSigners?: number;
  nowUnixSec?: number;
  expectedChainId?: string;
  expectedRealmPath?: string;
}

export interface PoRReserve {
  reserveId: string;
  assetSymbol: string;
  custodian: string;
  assetType: string;
  decimals: number;
  minBackingBps: bigint;
  maxAgeSec: number;
  mintCapScaled: bigint;
  manualPaused: boolean;
  autoPaused: boolean;
  mintAllowed: boolean;
  hasAttestation: boolean;
  reservesScaled: bigint;
  liabilitiesScaled: bigint;
  navScaled: bigint;
  backingRatioBps: bigint;
  timestamp: number;
  blockHeight: number;
  roundId: bigint;
  signerCount: number;
}

export interface PoRSnapshot {
  chainId: string;
  blockHeight: number;
  blockTime: number;
  threshold: number;
  signerCount: number;
  reserves: PoRReserve[];
}

export type PoRGuardReason =
  | "ok"
  | "reserve_not_configured"
  | "manual_pause_active"
  | "undercollateralized_circuit_breaker"
  | "no_reserve_attestation"
  | "attestation_expired"
  | "backing_below_minimum_bps"
  | "mint_breaches_backing_ratio"
  | "exceeds_mint_cap";

export interface PoRHealthStatus {
  reserveId: string;
  healthy: boolean;
  reason: PoRGuardReason;
  backingRatioBps: bigint;
  minBackingBps: bigint;
  ageSec: number;
}

// ---------------- Adena Wallet ----------------

export interface AdenaMsgCall {
  type: "/vm.m_call";
  value: {
    caller: string;
    send: string;
    pkg_path: string;
    func: string;
    args: string[];
  };
}

export type AdenaMessage = AdenaMsgCall;

export interface TxManifest {
  label: string;
  messages: AdenaMessage[];
  gasFee: number;
  gasWanted: number;
  memo?: string;
}

export interface AdenaResponse<T = unknown> {
  code?: number;
  status: "success" | "failure" | string;
  type?: string;
  message?: string;
  data?: T;
}

export interface AdenaAccountData {
  address: string;
  chainId?: string;
  coins?: string;
  status?: string;
}

export interface AdenaProvider {
  AddEstablish(name: string): Promise<AdenaResponse>;
  GetAccount(): Promise<AdenaResponse<AdenaAccountData>>;
  DoContract(params: {
    messages: AdenaMessage[];
    gasFee?: number;
    gasWanted?: number;
    memo?: string;
  }): Promise<AdenaResponse<{ hash?: string; height?: string }>>;
  SwitchNetwork?(chainId: string): Promise<AdenaResponse>;
}
