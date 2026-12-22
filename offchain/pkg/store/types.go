package store

import (
	"time"

	"github.com/AstroTeam/AstroLend/offchain/pkg/oracle"
)

type MarketSnapshot struct {
	MarketID            string `json:"market_id"`
	LoanKind            uint8  `json:"loan_kind"`
	LoanAsset           string `json:"loan_asset"`
	LoanTokenKey        string `json:"loan_token_key"`
	LoanDecimals        uint8  `json:"loan_decimals"`
	CollKind            uint8  `json:"coll_kind"`
	CollAsset           string `json:"coll_asset"`
	CollTokenKey        string `json:"coll_token_key"`
	CollDecimals        uint8  `json:"coll_decimals"`
	OracleID            string `json:"oracle_id"`
	IRMID               string `json:"irm_id"`
	CollFeedID          string `json:"coll_feed_id"`
	LoanFeedID          string `json:"loan_feed_id"`
	CollPoRReserveID    string `json:"coll_por_reserve_id"`
	LoanPoRReserveID    string `json:"loan_por_reserve_id"`
	LLTVBps             uint64 `json:"lltv_bps"`
	TotalSupplyAssets   uint64 `json:"total_supply_assets"`
	TotalSupplyShares   uint64 `json:"total_supply_shares"`
	TotalBorrowAssets   uint64 `json:"total_borrow_assets"`
	TotalBorrowShares   uint64 `json:"total_borrow_shares"`
	InsuranceReserve    uint64 `json:"insurance_reserve"`
	ProtocolFeeAssets   uint64 `json:"protocol_fee_assets"`
	SupplyCap           uint64 `json:"supply_cap"`
	BorrowCap           uint64 `json:"borrow_cap"`
	FeeBps              uint64 `json:"fee_bps"`
	BorrowRatePerSecWad uint64 `json:"borrow_rate_per_sec_wad"`
	BorrowPaused        bool   `json:"borrow_paused"`
	SupplyPaused        bool   `json:"supply_paused"`
	LiquidationPaused   bool   `json:"liquidation_paused"`
	LastUpdate          int64  `json:"last_update"`

	// Enriched off-chain fields
	UtilizationBps uint64 `json:"utilization_bps"`
	BorrowAprBps   uint64 `json:"borrow_apr_bps"`
	SupplyAprBps   uint64 `json:"supply_apr_bps"`
	BorrowerCount  int    `json:"borrower_count"`
	CollPriceUSD8  uint64 `json:"coll_price_usd8"`
	LoanPriceUSD8  uint64 `json:"loan_price_usd8"`
	TVLUSD8        uint64 `json:"tvl_usd8"`
}

type MarketsResponse struct {
	Markets []MarketSnapshot `json:"markets"`
}

type BorrowPositionSnapshot struct {
	User         string `json:"user"`
	SupplyShares uint64 `json:"supply_shares"`
	BorrowShares uint64 `json:"borrow_shares"`
	Collateral   uint64 `json:"collateral"`
}

type BorrowPositionsResponse struct {
	MarketID  string                   `json:"market_id"`
	Positions []BorrowPositionSnapshot `json:"positions"`
	Total     int                      `json:"total"`
}

type UserPositionSnapshot struct {
	MarketID     string `json:"market_id"`
	User         string `json:"user"`
	SupplyShares uint64 `json:"supply_shares"`
	BorrowShares uint64 `json:"borrow_shares"`
	Collateral   uint64 `json:"collateral"`
}

type VaultAllocation struct {
	Key             string `json:"key"`
	CoreID          string `json:"core_id"`
	MarketID        string `json:"market_id"`
	CapAssets       uint64 `json:"cap_assets"`
	AllocatedAssets uint64 `json:"allocated_assets"`
	Enabled         bool   `json:"enabled"`
}

type PendingUint64 struct {
	Pending bool   `json:"pending"`
	Value   uint64 `json:"value"`
	ValidAt int64  `json:"valid_at"`
}

type PendingCap struct {
	Key       string `json:"key"`
	CoreID    string `json:"core_id"`
	MarketID  string `json:"market_id"`
	CapAssets uint64 `json:"cap_assets"`
	ValidAt   int64  `json:"valid_at"`
}

type VaultSnapshot struct {
	Name            string            `json:"name"`
	Symbol          string            `json:"symbol"`
	VaultAddress    string            `json:"vault_address"`
	RegistryKey     string            `json:"registry_key"`
	LoanTokenKey    string            `json:"loan_token_key"`
	Paused          bool              `json:"paused"`
	Owner           string            `json:"owner"`
	Curator         string            `json:"curator"`
	Allocator       string            `json:"allocator"`
	Guardian        string            `json:"guardian"`
	TotalSupply     uint64            `json:"total_supply"`
	TotalAssets     uint64            `json:"total_assets"`
	IdleAssets      uint64            `json:"idle_assets"`
	MgmtFeeBps      uint64            `json:"mgmt_fee_bps"`
	PerfFeeBps      uint64            `json:"perf_fee_bps"`
	TimelockSec     int64             `json:"timelock_sec"`
	MarketsCount    int               `json:"markets_count"`
	SupplyQueue     []string          `json:"supply_queue"`
	WithdrawQueue   []string          `json:"withdraw_queue"`
	Allocations     []VaultAllocation `json:"allocations"`
	PendingTimelock PendingUint64     `json:"pending_timelock"`
	PendingMgmtFee  PendingUint64     `json:"pending_mgmt_fee"`
	PendingPerfFee  PendingUint64     `json:"pending_perf_fee"`
	PendingCaps     []PendingCap      `json:"pending_caps"`
	ProjectedApyBps uint64            `json:"projected_apy_bps"`
}

type RegistryListing struct {
	MarketID  string `json:"market_id"`
	Label     string `json:"label"`
	CorePath  string `json:"core_path"`
	VaultPath string `json:"vault_path"`
	RiskTier  string `json:"risk_tier"`
	Verified  bool   `json:"verified"`
}

type RegistrySnapshot struct {
	ActiveCore  string            `json:"active_core"`
	ActiveVault string            `json:"active_vault"`
	Markets     []RegistryListing `json:"markets"`
}

type OracleFeedPolicy struct {
	FeedID            string `json:"feed_id"`
	MaxAgeSec         int64  `json:"max_age_sec"`
	SafeModeStaleSec  int64  `json:"safe_mode_stale_sec"`
	FixedUSD8         uint64 `json:"fixed_usd8"`
	DepegGuardFeedID  string `json:"depeg_guard_feed_id"`
	MinDepegGuard8    uint64 `json:"min_depeg_guard8"`
	LatestPriceUSD8   uint64 `json:"latest_price_usd8"`
	IsSafeMode        bool   `json:"is_safe_mode"`
}

type OracleAdapterSnapshot struct {
	OracleVersion  string             `json:"oracle_version,omitempty"`
	Paused         bool               `json:"paused"`
	OracleV2Paused bool               `json:"oracle_v2_paused"`
	OracleV3Paused bool               `json:"oracle_v3_paused,omitempty"`
	Feeds          []OracleFeedPolicy `json:"feeds"`
}

type SwapDeskAssetSnapshot struct {
	AssetID      string `json:"asset_id"`
	Kind         uint8  `json:"kind"`
	FeedID       string `json:"feed_id"`
	OracleSource string `json:"oracle_source"`
	SpreadBps    uint64 `json:"spread_bps"`
	Inventory    uint64 `json:"inventory"`
	Enabled      bool   `json:"enabled"`
}

type SwapDeskSnapshot struct {
	Paused         bool                    `json:"paused"`
	Address        string                  `json:"address"`
	AusdInventory  uint64                  `json:"ausd_inventory"`
	UgnotInventory uint64                  `json:"ugnot_inventory"`
	Assets         []SwapDeskAssetSnapshot `json:"assets"`
}

type PerpAdapterSnapshot struct {
	Paused      bool   `json:"paused"`
	VaultPaused bool   `json:"vault_paused"`
	SalpNavUSD8 uint64 `json:"salp_nav_usd8"`
	AlpNavUSD8  uint64 `json:"alp_nav_usd8"`
	SalpValid   bool   `json:"salp_valid"`
	AlpValid    bool   `json:"alp_valid"`
}

type PledgedLockSummary struct {
	LockID          uint64 `json:"lock_id"`
	PoolKey         string `json:"pool_key"`
	TokenID         string `json:"token_id"`
	Liquidity       uint64 `json:"liquidity"`
	Depositor       string `json:"depositor"`
	Shares          uint64 `json:"shares"`
	HarvestCount    uint64 `json:"harvest_count"`
	TotalRepaidAusd uint64 `json:"total_repaid_ausd"`
}

type AstroLockAdapterSnapshot struct {
	Paused           bool                 `json:"paused"`
	Address          string               `json:"address"`
	BoundMarketID    string               `json:"bound_market_id"`
	AllpNavUSD8      uint64               `json:"allp_nav_usd8"`
	AllpValid        bool                 `json:"allp_valid"`
	SafeMode         bool                 `json:"safe_mode"`
	TotalSupply      uint64               `json:"total_supply"`
	BuyoutPoolAusd   uint64               `json:"buyout_pool_ausd"`
	BuyoutPoolShares uint64               `json:"buyout_pool_shares"`
	ActiveLockCount  int                  `json:"active_lock_count"`
	HarvestFeeBps    uint64               `json:"harvest_fee_bps"`
	KeeperBountyBps  uint64               `json:"keeper_bounty_bps"`
	TotalRepaidAusd  uint64               `json:"total_repaid_ausd"`
	TotalHarvests    uint64               `json:"total_harvests"`
	Locks            []PledgedLockSummary `json:"locks"`
}

type StorageLeaseSummary struct {
	LeaseID               uint64 `json:"lease_id"`
	Tenant                string `json:"tenant"`
	Sponsor               string `json:"sponsor"`
	RefundRecipient       string `json:"refund_recipient"`
	IsSponsored           bool   `json:"is_sponsored"`
	Label                 string `json:"label"`
	TargetRealmPath       string `json:"target_realm_path"`
	LeasedUgnot           uint64 `json:"leased_ugnot"`
	LeasedBytes           uint64 `json:"leased_bytes"`
	AusdBalance           uint64 `json:"ausd_balance"`
	HealthBps             uint64 `json:"health_bps"`
	BountyPerItemAusd     uint64 `json:"bounty_per_item_ausd"`
	MaxBountyPerItemAusd  uint64 `json:"max_bounty_per_item_ausd"`
	LiveBountyPerItemAusd uint64 `json:"live_bounty_per_item_ausd"`
	MaxBountySweepAusd    uint64 `json:"max_bounty_sweep_ausd"`
	TotalRentPaidAusd     uint64 `json:"total_rent_paid_ausd"`
	TotalOriginationFee   uint64 `json:"total_origination_fee_ausd"`
	TotalPruned           uint64 `json:"total_pruned"`
	TotalFreedBytes       uint64 `json:"total_freed_bytes"`
	TotalBountyPaidAusd   uint64 `json:"total_bounty_paid_ausd"`
	HasPrunable           bool   `json:"has_prunable"`
	ExpiredCount          uint64 `json:"expired_count"`
	OldestExpiredAt       int64  `json:"oldest_expired_at"`
	CreatedAt             int64  `json:"created_at"`
	LastRentAccrual       int64  `json:"last_rent_accrual"`
	Active                bool   `json:"active"`
}

type StoragePoolSnapshot struct {
	Address                  string                `json:"address"`
	Paused                   bool                  `json:"paused"`
	AusdTokenKey             string                `json:"ausd_token_key"`
	BountyPolicyID           string                `json:"bounty_policy_id"`
	StoragePriceUgnot        uint64                `json:"storage_price_ugnot"`
	TotalGnotAssets          uint64                `json:"total_gnot_assets"`
	TotalLeasedGnot          uint64                `json:"total_leased_gnot"`
	IdleUgnot                uint64                `json:"idle_ugnot"`
	TotalShares              uint64                `json:"total_shares"`
	SharePriceWad            uint64                `json:"share_price_wad"`
	UtilizationBps           uint64                `json:"utilization_bps"`
	RentAprBps               uint64                `json:"rent_apr_bps"`
	MinCollRatioBps          uint64                `json:"min_coll_ratio_bps"`
	LiqRatioBps              uint64                `json:"liq_ratio_bps"`
	OriginationFeeBps        uint64                `json:"origination_fee_bps"`
	ProtocolFeeBps           uint64                `json:"protocol_fee_bps"`
	SweeperProtoFeeBps       uint64                `json:"sweeper_proto_fee_bps"`
	InsuranceReserveBps      uint64                `json:"insurance_reserve_bps"`
	TotalTenantAusd          uint64                `json:"total_tenant_ausd"`
	TotalUnclaimedYieldAusd  uint64                `json:"total_unclaimed_yield_ausd"`
	YieldStreamRemainingAusd uint64                `json:"yield_stream_remaining_ausd"`
	TreasuryFeeAusd          uint64                `json:"treasury_fee_ausd"`
	InsuranceReserveAusd     uint64                `json:"insurance_reserve_ausd"`
	TotalRentCollectedAusd   uint64                `json:"total_rent_collected_ausd"`
	TotalOriginationFees     uint64                `json:"total_origination_fees_ausd"`
	TotalSweeperFees         uint64                `json:"total_sweeper_fees_ausd"`
	TotalBountiesPaidAusd    uint64                `json:"total_bounties_paid_ausd"`
	TotalPrunedItems         uint64                `json:"total_pruned_items"`
	TotalFreedBytes          uint64                `json:"total_freed_bytes"`
	TotalBadDebtUgnot        uint64                `json:"total_bad_debt_ugnot"`
	ActiveLeaseCount         int                   `json:"active_lease_count"`
	Leases                   []StorageLeaseSummary `json:"leases"`
}

type StGnotAdapterSnapshot struct {
	AdapterID              string `json:"adapter_id"`
	OracleID               string `json:"oracle_id"`
	Address                string `json:"address"`
	Paused                 bool   `json:"paused"`
	SafeMode               bool   `json:"safe_mode"`
	OracleStale            bool   `json:"oracle_stale"`
	EscrowShares           uint64 `json:"escrow_shares"`
	SharePriceWad          uint64 `json:"share_price_wad"`
	DiscountedNavUSD8      uint64 `json:"discounted_nav_usd8"`
	HaircutBps             uint64 `json:"haircut_bps"`
	MaxSafeUtilBps         uint64 `json:"max_safe_util_bps"`
	HarvestFeeBps          uint64 `json:"harvest_fee_bps"`
	KeeperBountyBps        uint64 `json:"keeper_bounty_bps"`
	TotalClaimedVaultAusd  uint64 `json:"total_claimed_vault_ausd"`
	TotalRepaidAusd        uint64 `json:"total_repaid_ausd"`
	TotalTreasuryFeesAusd  uint64 `json:"total_treasury_fees_ausd"`
	TreasuryFeeAusd        uint64 `json:"treasury_fee_ausd"`
	TotalHarvests          uint64 `json:"total_harvests"`
}

type GrantProgramSummary struct {
	ProgramID      uint64 `json:"program_id"`
	Name           string `json:"name"`
	Sponsor        string `json:"sponsor"`
	BudgetAusd     uint64 `json:"budget_ausd"`
	AllocatedAusd  uint64 `json:"allocated_ausd"`
	MaxLeaseUgnot  uint64 `json:"max_lease_ugnot"`
	MaxDepositAusd uint64 `json:"max_deposit_ausd"`
	Active         bool   `json:"active"`
}

type SponsoredLeaseSummary struct {
	LeaseID               uint64 `json:"lease_id"`
	ProgramID             uint64 `json:"program_id"`
	Tenant                string `json:"tenant"`
	TargetRealm           string `json:"target_realm"`
	InitialDepositAusd    uint64 `json:"initial_deposit_ausd"`
	RecoupedAusd          uint64 `json:"recouped_ausd"`
	TotalTopUpAusd        uint64 `json:"total_topup_ausd"`
	CumulativeRevenueAusd uint64 `json:"cumulative_revenue_ausd"`
	CreditTier            uint8  `json:"credit_tier"`
	Active                bool   `json:"active"`
}

type StorageGrantsSnapshot struct {
	Address              string                  `json:"address"`
	Paused               bool                    `json:"paused"`
	PlatformFeeBps       uint64                  `json:"platform_fee_bps"`
	TopUpSplitBps        uint64                  `json:"topup_split_bps"`
	TreasuryFeeAusd      uint64                  `json:"treasury_fee_ausd"`
	TotalPlatformFees    uint64                  `json:"total_platform_fees"`
	TotalFundedAusd      uint64                  `json:"total_funded_ausd"`
	TotalSponsoredAusd   uint64                  `json:"total_sponsored_ausd"`
	TotalRevenueRouted   uint64                  `json:"total_revenue_routed"`
	TotalRecoupedToDaos  uint64                  `json:"total_recouped_to_daos"`
	Programs             []GrantProgramSummary   `json:"programs"`
	SponsoredLeases      []SponsoredLeaseSummary `json:"sponsored_leases"`
}

type StorageRegistrySnapshot struct {
	Version             uint64 `json:"version"`
	Admin               string `json:"admin"`
	ActiveVault         string `json:"active_vault"`
	ActiveBountyPolicy  string `json:"active_bounty_policy"`
	ActiveStGnotAdapter string `json:"active_stgnot_adapter"`
	ActiveGrants        string `json:"active_grants"`
	ActiveBonds         string `json:"active_bonds"`
	ActiveShowcase      string `json:"active_showcase"`
	ActiveLegacyPool    string `json:"active_legacy_pool"`
}

type TTLShowcaseSnapshot struct {
	Address          string `json:"address"`
	Paused           bool   `json:"paused"`
	BoundLeaseID     uint64 `json:"bound_lease_id"`
	RouteFeeAusd     uint64 `json:"route_fee_ausd"`
	UseGrantsRouter  bool   `json:"use_grants_router"`
	TotalEntries     int    `json:"total_entries"`
	ExpiredCount     uint64 `json:"expired_count"`
	ActiveCount      uint64 `json:"active_count"`
	StoredBytes      uint64 `json:"stored_bytes"`
	OldestExpiredAt  int64  `json:"oldest_expired_at"`
	TotalOrderWrites uint64 `json:"total_order_writes"`
	TotalGameWrites  uint64 `json:"total_game_writes"`
	TotalCacheWrites uint64 `json:"total_cache_writes"`
	TotalPruned      uint64 `json:"total_pruned"`
	TotalFreedBytes  uint64 `json:"total_freed_bytes"`
	TotalFeesRouted  uint64 `json:"total_fees_routed"`
}

type PaginatedLeasesResponse struct {
	Total  int                   `json:"total"`
	Leases []StorageLeaseSummary `json:"leases"`
}

type TTLBoardEntry struct {
	Key       string `json:"key"`
	Owner     string `json:"owner"`
	Payload   string `json:"payload"`
	CreatedAt int64  `json:"created_at"`
	ExpiresAt int64  `json:"expires_at"`
	EstBytes  uint64 `json:"est_bytes"`
	Expired   bool   `json:"expired"`
}

type TTLBoardSnapshot struct {
	Address         string          `json:"address"`
	BoundLeaseID    uint64          `json:"bound_lease_id"`
	PostFeeAusd     uint64          `json:"post_fee_ausd"`
	TotalEntries    uint64          `json:"total_entries"`
	ActiveEntries   uint64          `json:"active_entries"`
	ExpiredEntries  uint64          `json:"expired_entries"`
	StoredBytes     uint64          `json:"stored_bytes"`
	TotalPruned     uint64          `json:"total_pruned"`
	TotalFreedBytes uint64          `json:"total_freed_bytes"`
	Entries         []TTLBoardEntry `json:"entries"`
}

type InvariantResult struct {
	OK    bool   `json:"ok"`
	Error string `json:"error"`
}

type ProtocolSnapshot struct {
	ChainID              string                        `json:"chain_id"`
	BlockHeight          int64                         `json:"block_height"`
	BlockTime            time.Time                     `json:"block_time"`
	IndexedAt            time.Time                     `json:"indexed_at"`
	TotalTVLUSD8         uint64                        `json:"total_tvl_usd8"`
	TotalBorrowUSD8      uint64                        `json:"total_borrow_usd8"`
	Markets              []MarketSnapshot              `json:"markets"`
	Vault                VaultSnapshot                 `json:"vault"`
	Registry             RegistrySnapshot              `json:"registry"`
	OracleAdapter        OracleAdapterSnapshot         `json:"oracle_adapter"`
	SwapDesk             *SwapDeskSnapshot             `json:"swap_desk,omitempty"`
	RouterActive         bool                          `json:"router_active,omitempty"`
	AstroLock             *AstroLockAdapterSnapshot     `json:"astro_lock,omitempty"`
	StoragePool           *StoragePoolSnapshot          `json:"storage_pool,omitempty"`
	StorageVault          *StoragePoolSnapshot          `json:"storage_vault,omitempty"`
	StGnotAdapter         *StGnotAdapterSnapshot        `json:"stgnot_adapter,omitempty"`
	StorageGrants         *StorageGrantsSnapshot        `json:"storage_grants,omitempty"`
	StorageRegistry       *StorageRegistrySnapshot      `json:"storage_registry,omitempty"`
	TTLShowcase           *TTLShowcaseSnapshot          `json:"ttl_showcase,omitempty"`
	TTLBoard              *TTLBoardSnapshot             `json:"ttl_board,omitempty"`
	PoR                   oracle.PoRRealmState          `json:"por"`
	Prices                map[string]oracle.PriceBundle `json:"prices"`
	CoreInvariant         InvariantResult               `json:"core_invariant"`
	VaultInvariant        InvariantResult               `json:"vault_invariant"`
	StoragePoolInvariant  *InvariantResult              `json:"storage_pool_invariant,omitempty"`
	StorageVaultInvariant *InvariantResult              `json:"storage_vault_invariant,omitempty"`
	StGnotInvariant       *InvariantResult              `json:"stgnot_invariant,omitempty"`
	StorageGrantsInvariant *InvariantResult             `json:"storage_grants_invariant,omitempty"`
	DegradedSubsystems    []string                      `json:"degraded_subsystems,omitempty"`
}

type MarketRiskSummary struct {
	MarketID          string `json:"market_id"`
	Pair              string `json:"pair"`
	UtilizationBps    uint64 `json:"utilization_bps"`
	TotalSupplyAssets uint64 `json:"total_supply_assets"`
	TotalBorrowAssets uint64 `json:"total_borrow_assets"`
	InsuranceReserve  uint64 `json:"insurance_reserve"`
	SolvencyOK        bool   `json:"solvency_ok"`
	CollPoRHealthy    bool   `json:"coll_por_healthy"`
	CollPoRReason     string `json:"coll_por_reason,omitempty"`
	LoanPoRHealthy    bool   `json:"loan_por_healthy"`
	LoanPoRReason     string `json:"loan_por_reason,omitempty"`
	SafeMode          bool   `json:"safe_mode"`
}

type BridgeHealthReport struct {
	ReserveID string `json:"reserve_id"`
	Healthy   bool   `json:"healthy"`
	Reason    string `json:"reason"`
}

type SolvencyReport struct {
	Schema            string               `json:"schema"`
	ChainID           string               `json:"chain_id"`
	BlockHeight       int64                `json:"block_height"`
	CheckedAt         time.Time            `json:"checked_at"`
	Healthy           bool                 `json:"healthy"`
	CoreInvariant        InvariantResult      `json:"core_invariant"`
	VaultInvariant       InvariantResult      `json:"vault_invariant"`
	SwapDeskInvariant      *InvariantResult     `json:"swap_desk_invariant,omitempty"`
	AstroLockInvariant     *InvariantResult     `json:"astro_lock_invariant,omitempty"`
	StoragePoolInvariant   *InvariantResult     `json:"storage_pool_invariant,omitempty"`
	StorageVaultInvariant  *InvariantResult     `json:"storage_vault_invariant,omitempty"`
	StGnotInvariant        *InvariantResult     `json:"stgnot_invariant,omitempty"`
	StorageGrantsInvariant *InvariantResult     `json:"storage_grants_invariant,omitempty"`
	Bridges           []BridgeHealthReport `json:"bridges"`
	Markets           []MarketRiskSummary  `json:"markets"`
	VaultTotalAssets  uint64               `json:"vault_total_assets"`
	VaultTotalSupply  uint64               `json:"vault_total_supply"`
	Alerts            []string             `json:"alerts"`
	AttestationHex    string               `json:"attestation_hex"`
}
