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
	Paused         bool               `json:"paused"`
	OracleV2Paused bool               `json:"oracle_v2_paused"`
	Feeds          []OracleFeedPolicy `json:"feeds"`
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
	Paused          bool                 `json:"paused"`
	Address         string               `json:"address"`
	BoundMarketID   string               `json:"bound_market_id"`
	AllpNavUSD8     uint64               `json:"allp_nav_usd8"`
	AllpValid       bool                 `json:"allp_valid"`
	SafeMode        bool                 `json:"safe_mode"`
	TotalSupply     uint64               `json:"total_supply"`
	BuyoutPoolAusd  uint64               `json:"buyout_pool_ausd,omitempty"`
	BuyoutPoolShares uint64              `json:"buyout_pool_shares,omitempty"`
	ActiveLockCount int                  `json:"active_lock_count"`
	HarvestFeeBps   uint64               `json:"harvest_fee_bps"`
	KeeperBountyBps uint64               `json:"keeper_bounty_bps"`
	TotalRepaidAusd uint64               `json:"total_repaid_ausd"`
	TotalHarvests   uint64               `json:"total_harvests"`
	Locks           []PledgedLockSummary `json:"locks"`
}

type StorageLeaseSummary struct {
	LeaseID           uint64 `json:"lease_id"`
	Tenant            string `json:"tenant"`
	Sponsor           string `json:"sponsor"`
	Label             string `json:"label"`
	TargetRealmPath   string `json:"target_realm_path"`
	LeasedUgnot       uint64 `json:"leased_ugnot"`
	LeasedBytes       uint64 `json:"leased_bytes"`
	AusdBalance       uint64 `json:"ausd_balance"`
	HealthBps         uint64 `json:"health_bps"`
	BountyPerItemAusd uint64 `json:"bounty_per_item_ausd"`
	MaxBountySweepAusd uint64 `json:"max_bounty_sweep_ausd"`
	TotalRentPaidAusd uint64 `json:"total_rent_paid_ausd"`
	TotalPruned       uint64 `json:"total_pruned"`
	TotalFreedBytes   uint64 `json:"total_freed_bytes"`
	TotalBountyPaidAusd uint64 `json:"total_bounty_paid_ausd"`
	HasPrunable       bool   `json:"has_prunable"`
	ExpiredCount      uint64 `json:"expired_count"`
	CreatedAt         int64  `json:"created_at"`
	LastRentAccrual   int64  `json:"last_rent_accrual"`
	Active            bool   `json:"active"`
}

type StoragePoolSnapshot struct {
	Address                string                `json:"address"`
	Paused                 bool                  `json:"paused"`
	AusdTokenKey           string                `json:"ausd_token_key"`
	StoragePriceUgnot      uint64                `json:"storage_price_ugnot"`
	TotalGnotAssets        uint64                `json:"total_gnot_assets"`
	TotalLeasedGnot        uint64                `json:"total_leased_gnot"`
	IdleUgnot              uint64                `json:"idle_ugnot"`
	TotalShares            uint64                `json:"total_shares"`
	UtilizationBps         uint64                `json:"utilization_bps"`
	RentAprBps             uint64                `json:"rent_apr_bps"`
	MinCollRatioBps        uint64                `json:"min_coll_ratio_bps"`
	LiqRatioBps            uint64                `json:"liq_ratio_bps"`
	ProtocolFeeBps         uint64                `json:"protocol_fee_bps"`
	TotalTenantAusd        uint64                `json:"total_tenant_ausd"`
	TotalUnclaimedYieldAusd uint64               `json:"total_unclaimed_yield_ausd"`
	TreasuryFeeAusd        uint64                `json:"treasury_fee_ausd"`
	InsuranceReserveAusd   uint64                `json:"insurance_reserve_ausd,omitempty"`
	TotalRentCollectedAusd uint64                `json:"total_rent_collected_ausd"`
	TotalBountiesPaidAusd  uint64                `json:"total_bounties_paid_ausd"`
	TotalPrunedItems       uint64                `json:"total_pruned_items"`
	TotalFreedBytes        uint64                `json:"total_freed_bytes"`
	ActiveLeaseCount       int                   `json:"active_lease_count"`
	Leases                 []StorageLeaseSummary `json:"leases"`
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
	AstroLock            *AstroLockAdapterSnapshot     `json:"astro_lock,omitempty"`
	StoragePool          *StoragePoolSnapshot          `json:"storage_pool,omitempty"`
	TTLBoard             *TTLBoardSnapshot             `json:"ttl_board,omitempty"`
	PoR                  oracle.PoRRealmState          `json:"por"`
	Prices               map[string]oracle.PriceBundle `json:"prices"`
	CoreInvariant        InvariantResult               `json:"core_invariant"`
	VaultInvariant       InvariantResult               `json:"vault_invariant"`
	StoragePoolInvariant *InvariantResult              `json:"storage_pool_invariant,omitempty"`
	DegradedSubsystems   []string                      `json:"degraded_subsystems,omitempty"`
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
	SwapDeskInvariant    *InvariantResult     `json:"swap_desk_invariant,omitempty"`
	AstroLockInvariant   *InvariantResult     `json:"astro_lock_invariant,omitempty"`
	StoragePoolInvariant *InvariantResult     `json:"storage_pool_invariant,omitempty"`
	Bridges           []BridgeHealthReport `json:"bridges"`
	Markets           []MarketRiskSummary  `json:"markets"`
	VaultTotalAssets  uint64               `json:"vault_total_assets"`
	VaultTotalSupply  uint64               `json:"vault_total_supply"`
	Alerts            []string             `json:"alerts"`
	AttestationHex    string               `json:"attestation_hex"`
}
