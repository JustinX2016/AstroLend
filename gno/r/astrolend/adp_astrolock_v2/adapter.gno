// Package adp_astrolock_v2 bridges AstroLend's immutable core_v1 to AstroLock & AstroSwap
// for Self-Repaying LP Loans ("allp" collateral + "astrolock_nav_v1" Fair-LP NAV oracle).
//
// Key properties:
//   - Non-destructive LP custody: LP Position NFTs remain locked inside AstroLock at all times.
//   - Front-run-proof custody: Borrower calls ReservePledge(lockID) -> astrolock.TransferLockOwnership(lockID, selfAddr)
//     -> PledgeLock(lockID, packedObs), which verifies pendingPledgers[lockID] == caller and ensures FeeRecipient == selfAddr.
//   - Self-Repaying Loop: Anyone/Keeper calls HarvestAndRepay(lockID, marketID, packedObs) to collect
//     accrued DEX trading fees, convert via swap_desk_v2 into aUSD, and repay core_v1 debt automatically.
//   - Flash-swap-resistant Fair-LP valuation using 128-bit integer geometric mean + pool safety haircut.
package adp_astrolock_v2

import (
	"chain"
	"chain/runtime/unsafe"
	"errors"
	"strconv"
	"strings"
	"time"

	"gno.land/p/astrooracle/types_v2"
	"gno.land/p/astrolend/fp"
	"gno.land/p/astrolend/interfaces"
	"gno.land/p/astrolend/math"
	"gno.land/p/astrolend/types"
	"gno.land/p/nt/avl/v0"
	"gno.land/r/astrolend/core_v1"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/astrolend/swap_desk_v2"
	"gno.land/r/astrolock/astrolock"
	"gno.land/r/astrolock/astroswap"
	"gno.land/r/ausd/ausd"
	"gno.land/r/nt/grc20reg/v0"
)

const (
	DefaultFallbackAdminPath = "gno.land/r/astrolend/governance"
	AdapterID                = "allp_v2"
	OracleID                 = "astrolock_nav_v2"
	FeedID                   = "ALLP/USD"
	AusdFeedID               = "AUSD/USD"
	ReceiptDecimals          = uint8(6)
	MaxPledgedLocks          = 64
	DefaultMinPledgeUSD6     = uint64(100_000_000) // $100.00 default minimum pledge value
	MinPledgeUSD6            = DefaultMinPledgeUSD6
	MaxHaircutBps            = uint64(5_000)       // 50.00% max haircut
	DefaultHaircutBps        = uint64(1_500)       // 15.00% default haircut
	DefaultHarvestFeeBps     = uint64(1_000)       // 10.00% protocol sweep fee on harvested aUSD
	DefaultKeeperBountyBps   = uint64(100)         // 1.00% keeper bounty on harvested aUSD
	DefaultHarvestCooldown   = int64(900)          // 15m default cooldown
	DefaultBuyoutAuctionSec  = int64(3_600)        // 1h Dutch buyout auction
	DefaultGovTimelockSec    = int64(86_400)       // 24h governance timelock
	MaxRemainingLockSec      = int64(4 * 365 * 86_400)
	MaxHarvestFeeBps         = uint64(2_000)       // 20.00% max protocol fee
	MaxKeeperBountyBps       = uint64(500)         // 5.00% max keeper bounty
	maxInt64                 = uint64(1<<63 - 1)
)

var (
	ErrAlreadyPledged  = errors.New("adp_astrolock: lock already pledged")
	ErrLockNotPledged  = errors.New("adp_astrolock: lock not actively pledged")
	ErrNotReserved     = errors.New("adp_astrolock: lock pledge not reserved by caller")
	ErrPoolNotEnabled  = errors.New("adp_astrolock: pool not enabled")
	ErrInvalidLock     = errors.New("adp_astrolock: lock does not meet custody/LP requirements")
	ErrTooManyLocks    = errors.New("adp_astrolock: active pledged locks cap reached")
	ErrPledgeCap       = errors.New("adp_astrolock: pool credit cap exceeded")
	ErrBorrowerSolvent = errors.New("adp_astrolock: depositor still owns full receipt shares")
	ErrHarvestCooldown = errors.New("adp_astrolock: harvest cooldown active")
	ErrSubDustHarvest  = errors.New("adp_astrolock: harvest below 1 borrow share")
	ErrBurnedLock      = errors.New("adp_astrolock: underlying LP position is burned")
	ErrExcessLockDur   = errors.New("adp_astrolock: lock duration exceeds 4y maximum")
	ErrNoEscrowFees    = errors.New("adp_astrolock: no escrowed fees for lock")
)

type PoolConfig struct {
	PoolKey           string
	Token0Key         string
	Token0Decimals    uint8
	Token0FeedID      string // optional oracle_adapter feed ID ("" = 0 credit for this leg)
	Token0DeskAssetID string // optional swap_desk_v2 asset ID for Auto-Repay conversion
	Token1Key         string
	Token1Decimals    uint8
	Token1FeedID      string
	Token1DeskAssetID string
	HaircutBps        uint64
	MaxCreditUSD6     uint64
	Enabled           bool
	PledgeEnabled     bool
}

type PledgedLock struct {
	LockID              uint64
	PoolKey             string
	TokenID             string
	Liquidity           uint64
	Depositor           address
	Shares              uint64
	PledgedAt           int64
	Seized              bool
	SeizedAt            int64
	HarvestCount        uint64
	LastHarvestAt       int64
	TotalFeesRepaidAusd uint64
	Active              bool
}

type poolSnapshot struct {
	Reserve0       uint64
	Reserve1       uint64
	TotalLiquidity uint64
}

type astroLockAdapter struct{}
type astroLockNavOracle struct{}

var (
	selfAddr        address
	admin           address
	pendingAdmin    address
	guardian        address
	coreAddr        address
	feeRecipient    address
	boundMarketID   string
	primaryPoolKey  string
	paused          bool
	reentrancyDepth int

	harvestFeeBps        uint64
	keeperBountyBps      uint64
	harvestCooldownSec   int64
	minPledgeUSD6        uint64
	totalSupply          uint64
	totalActiveLiquidity uint64
	buyoutPoolAusd       uint64
	buyoutPoolShares     uint64
	totalRepaidAusd      uint64
	totalHarvests        uint64

	hasPendingCore       bool
	pendingCoreAddr      address
	pendingCoreValidAt   int64
	hasPendingMarket     bool
	pendingMarketID      string
	pendingMarketValidAt int64
	hasPendingHaircut    bool
	pendingHaircutPool   string
	pendingHaircutBps    uint64
	pendingHaircutValid  int64

	poolConfigs            avl.Tree // poolKey -> *PoolConfig
	poolOrder              []string
	pendingPledgers        avl.Tree // padLockID(lockID) -> address
	pledgedLocks           avl.Tree // padID(lockID) -> *PledgedLock
	activeLockIDs          []uint64
	balances               avl.Tree // addr -> uint64
	userPledgedShares      avl.Tree // depositor addr -> uint64
	activeDepositors       avl.Tree // depositor addr -> address
	seizedDeficit          avl.Tree // depositor addr -> uint64
	seizedHolderBal        avl.Tree // addr -> uint64
	redeemableBuyoutShares avl.Tree // depositor addr -> uint64
	lockEscrowedFees       avl.Tree // padLockID(lockID)+":"+tokKey -> uint64
)

func init(cur realm) {
	selfAddr = cur.Address()
	deployer := cur.Previous().Address()
	if !deployer.IsValid() || deployer == selfAddr {
		deployer = chain.PackageAddress(DefaultFallbackAdminPath)
	}
	admin = deployer
	guardian = deployer
	feeRecipient = deployer
	coreAddr = core_v1.Address()
	harvestFeeBps = DefaultHarvestFeeBps
	keeperBountyBps = DefaultKeeperBountyBps
	harvestCooldownSec = DefaultHarvestCooldown
	minPledgeUSD6 = DefaultMinPledgeUSD6
}

func rejectUnexpectedSend(cur realm) {
	if cur.Previous().IsUserCall() && len(unsafe.OriginSend()) > 0 {
		panic(types.ErrInvalidAmount)
	}
}

func assertAdmin(cur realm) {
	if cur.Previous().Address() != admin {
		panic(types.ErrUnauthorized)
	}
}

func assertAdminOrGuardian(cur realm) {
	caller := cur.Previous().Address()
	if caller != admin && caller != guardian {
		panic(types.ErrUnauthorized)
	}
}

func enterNonReentrant() {
	if reentrancyDepth != 0 {
		panic(types.ErrReentrancy)
	}
	reentrancyDepth = 1
}

func exitNonReentrant() {
	reentrancyDepth = 0
}

func mustInt64(v uint64) int64 {
	if v > maxInt64 {
		panic(types.ErrInvalidAmount)
	}
	return int64(v)
}

func Address() address        { return selfAddr }
func Admin() address          { return admin }
func PendingAdmin() address   { return pendingAdmin }
func IsPaused() bool          { return paused }
func BoundMarketID() string   { return boundMarketID }
func PrimaryPoolKey() string  { return primaryPoolKey }
func TotalSupply() uint64     { return totalSupply }
func TotalRepaidAusd() uint64 { return totalRepaidAusd }

// ---------------------------------------------------------------- Admin & Module Wiring

func ProposeAdmin(cur realm, candidate address) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if !candidate.IsValid() || candidate == selfAddr {
		panic(types.ErrInvalidConfig)
	}
	pendingAdmin = candidate
	chain.Emit("AdminProposed", "admin", admin.String(), "candidate", candidate.String())
}

func AcceptAdmin(cur realm) {
	rejectUnexpectedSend(cur)
	if !pendingAdmin.IsValid() || cur.Previous().Address() != pendingAdmin {
		panic(types.ErrUnauthorized)
	}
	old := admin
	admin = pendingAdmin
	pendingAdmin = address("")
	chain.Emit("AdminAccepted", "old", old.String(), "new", admin.String())
}

func CancelPendingAdmin(cur realm) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	pendingAdmin = address("")
}

func SetGuardian(cur realm, g address) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if !g.IsValid() || g == selfAddr {
		panic(types.ErrInvalidConfig)
	}
	guardian = g
}

func SetPaused(cur realm, p bool) {
	rejectUnexpectedSend(cur)
	if !p {
		assertAdmin(cur)
	} else {
		assertAdminOrGuardian(cur)
	}
	paused = p
	chain.Emit("AstroLockAdapterPaused", "paused", strconv.FormatBool(p))
}

func SetMinPledgeUSD6(cur realm, v uint64) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if v < 1_000_000 || v > 100_000_000_000 {
		panic(types.ErrInvalidConfig)
	}
	minPledgeUSD6 = v
}

func SetHarvestCooldownSec(cur realm, sec int64) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if sec < 0 || sec > 86_400 {
		panic(types.ErrInvalidConfig)
	}
	harvestCooldownSec = sec
}

func SetCoreAddress(cur realm, addr address) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if !addr.IsValid() || addr == selfAddr || totalSupply > 0 {
		panic(types.ErrInvalidConfig)
	}
	if addr != coreAddr {
		panic(types.ErrTimelockNotElapsed)
	}
}

func ProposeCoreAddress(cur realm, addr address) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if !addr.IsValid() || addr == selfAddr || totalSupply > 0 {
		panic(types.ErrInvalidConfig)
	}
	hasPendingCore = true
	pendingCoreAddr = addr
	pendingCoreValidAt = time.Now().Unix() + DefaultGovTimelockSec
}

func AcceptCoreAddress(cur realm) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if totalSupply > 0 {
		panic(types.ErrInvalidConfig)
	}
	if !hasPendingCore || time.Now().Unix() < pendingCoreValidAt {
		panic(types.ErrTimelockNotElapsed)
	}
	coreAddr = pendingCoreAddr
	hasPendingCore = false
	pendingCoreAddr = address("")
}

func CancelPendingCoreAddress(cur realm) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	hasPendingCore = false
	pendingCoreAddr = address("")
}

func validateBoundMarket(marketID string) {
	if marketID == "" {
		return
	}
	mParams, _, ok := core_v1.GetMarket(marketID)
	if !ok || mParams.CollKind != types.AssetCustomAdapter || mParams.CollTokenKey != AdapterID ||
		mParams.LoanKind != types.AssetGRC20 || mParams.LoanTokenKey != ausd.RegistryKey {
		panic(types.ErrInvalidConfig)
	}
}

func SetBoundMarket(cur realm, marketID string) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if totalSupply > 0 {
		panic(types.ErrTimelockNotElapsed)
	}
	validateBoundMarket(marketID)
	boundMarketID = marketID
	chain.Emit("AstroLockBoundMarketSet", "market_id", marketID)
}

func ProposeBoundMarket(cur realm, marketID string) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	validateBoundMarket(marketID)
	hasPendingMarket = true
	pendingMarketID = marketID
	pendingMarketValidAt = time.Now().Unix() + DefaultGovTimelockSec
}

func AcceptBoundMarket(cur realm) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if !hasPendingMarket || time.Now().Unix() < pendingMarketValidAt {
		panic(types.ErrTimelockNotElapsed)
	}
	boundMarketID = pendingMarketID
	hasPendingMarket = false
	chain.Emit("AstroLockBoundMarketSet", "market_id", boundMarketID)
}

func SetHarvestFees(cur realm, feeBps, bountyBps uint64, recipient address) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if feeBps > MaxHarvestFeeBps || bountyBps > MaxKeeperBountyBps || feeBps+bountyBps > 2_500 {
		panic(types.ErrInvalidConfig)
	}
	if !recipient.IsValid() || recipient == selfAddr {
		panic(types.ErrInvalidConfig)
	}
	harvestFeeBps = feeBps
	keeperBountyBps = bountyBps
	feeRecipient = recipient
	chain.Emit("AstroLockHarvestFeesSet", "fee_bps", strconv.FormatUint(feeBps, 10), "bounty_bps", strconv.FormatUint(bountyBps, 10))
}

func ConfigurePool(
	cur realm,
	poolKey string,
	t0Key string,
	t0Dec uint8,
	t0FeedID string,
	t0DeskID string,
	t1Key string,
	t1Dec uint8,
	t1FeedID string,
	t1DeskID string,
	haircutBps uint64,
	maxCreditUSD6 uint64,
	enabled bool,
) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if poolKey == "" || t0Key == "" || t1Key == "" || haircutBps > MaxHaircutBps {
		panic(types.ErrInvalidConfig)
	}
	if t0FeedID == "" || t1FeedID == "" {
		panic(types.ErrInvalidConfig)
	}
	tok0 := grc20reg.Get(t0Key)
	tok1 := grc20reg.Get(t1Key)
	if tok0 == nil || tok1 == nil || uint8(tok0.GetDecimals()) != t0Dec || uint8(tok1.GetDecimals()) != t1Dec {
		panic(types.ErrInvalidConfig)
	}
	if prev := poolConfigs.Get(poolKey); prev != nil && totalSupply > 0 {
		pc := prev.(*PoolConfig)
		if pc.HaircutBps != haircutBps || pc.Token0Key != t0Key || pc.Token1Key != t1Key || pc.Token0FeedID != t0FeedID || pc.Token1FeedID != t1FeedID {
			panic(types.ErrTimelockNotElapsed)
		}
	}
	// P0-4 Single-pool isolation: an adapter instance cannot pool heterogeneous LP tokens under one fungible receipt.
	if enabled {
		if primaryPoolKey != "" && poolKey != primaryPoolKey {
			panic(types.ErrInvalidConfig)
		}
		if primaryPoolKey == "" {
			primaryPoolKey = poolKey
		}
	}
	if !poolConfigs.Has(poolKey) {
		poolOrder = append(poolOrder, poolKey)
	}
	poolConfigs.Set(poolKey, &PoolConfig{
		PoolKey:           poolKey,
		Token0Key:         t0Key,
		Token0Decimals:    t0Dec,
		Token0FeedID:      t0FeedID,
		Token0DeskAssetID: t0DeskID,
		Token1Key:         t1Key,
		Token1Decimals:    t1Dec,
		Token1FeedID:      t1FeedID,
		Token1DeskAssetID: t1DeskID,
		HaircutBps:        haircutBps,
		MaxCreditUSD6:     maxCreditUSD6,
		Enabled:           enabled,
		PledgeEnabled:     enabled,
	})
	chain.Emit("AstroLockPoolConfigured", "pool_key", poolKey, "haircut_bps", strconv.FormatUint(haircutBps, 10), "enabled", strconv.FormatBool(enabled))
}

func ProposePoolHaircut(cur realm, poolKey string, newHaircutBps uint64) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if poolConfigs.Get(poolKey) == nil || newHaircutBps > MaxHaircutBps {
		panic(types.ErrInvalidConfig)
	}
	hasPendingHaircut = true
	pendingHaircutPool = poolKey
	pendingHaircutBps = newHaircutBps
	pendingHaircutValid = time.Now().Unix() + DefaultGovTimelockSec
}

func AcceptPoolHaircut(cur realm) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	if !hasPendingHaircut || time.Now().Unix() < pendingHaircutValid {
		panic(types.ErrTimelockNotElapsed)
	}
	if cv := poolConfigs.Get(pendingHaircutPool); cv != nil {
		cv.(*PoolConfig).HaircutBps = pendingHaircutBps
	}
	hasPendingHaircut = false
}

func CancelPendingPoolHaircut(cur realm) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	hasPendingHaircut = false
}

func SetPoolPledgeEnabled(cur realm, poolKey string, pEnabled bool) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	cv := poolConfigs.Get(poolKey)
	if cv == nil {
		panic(ErrPoolNotEnabled)
	}
	cfg := cv.(*PoolConfig)
	if pEnabled && !cfg.Enabled {
		panic(ErrPoolNotEnabled)
	}
	cfg.PledgeEnabled = pEnabled
	chain.Emit("AstroLockPoolPledgeToggled", "pool_key", poolKey, "pledge_enabled", strconv.FormatBool(pEnabled))
}

func AdapterHandle() interfaces.AssetAdapter { return &astroLockAdapter{} }
func OracleHandle() interfaces.PriceOracle   { return &astroLockNavOracle{} }

func RegisterInCore(cur realm) {
	assertAdmin(cur)
	rejectUnexpectedSend(cur)
	core_v1.RegisterAssetAdapter(cross(cur), AdapterID, AdapterHandle())
	core_v1.RegisterOracle(cross(cur), OracleID, OracleHandle())
}

// ---------------------------------------------------------------- Ledger Helpers

func padLockID(id uint64) string {
	s := strconv.FormatUint(id, 10)
	if len(s) >= 20 {
		return s
	}
	const zeros = "00000000000000000000"
	return zeros[:20-len(s)] + s
}

func getBal(owner address) uint64 {
	v := balances.Get(owner.String())
	if v == nil {
		return 0
	}
	return v.(uint64)
}

func setBal(owner address, val uint64) {
	if val == 0 {
		balances.Remove(owner.String())
		return
	}
	balances.Set(owner.String(), val)
}

func getUserPledged(owner address) uint64 {
	v := userPledgedShares.Get(owner.String())
	if v == nil {
		return 0
	}
	return v.(uint64)
}

func setUserPledged(owner address, val uint64) {
	if val == 0 {
		userPledgedShares.Remove(owner.String())
		activeDepositors.Remove(owner.String())
		return
	}
	userPledgedShares.Set(owner.String(), val)
	activeDepositors.Set(owner.String(), owner)
}

func getTreeU64(tree *avl.Tree, k string) uint64 {
	v := tree.Get(k)
	if v == nil {
		return 0
	}
	return v.(uint64)
}

func setTreeU64(tree *avl.Tree, k string, val uint64) {
	if val == 0 {
		tree.Remove(k)
		return
	}
	tree.Set(k, val)
}

func getSeizedDeficit(dep address) uint64   { return getTreeU64(&seizedDeficit, dep.String()) }
func setSeizedDeficit(dep address, v uint64) { setTreeU64(&seizedDeficit, dep.String(), v) }
func getSeizedHolder(u address) uint64     { return getTreeU64(&seizedHolderBal, u.String()) }
func setSeizedHolder(u address, v uint64)  { setTreeU64(&seizedHolderBal, u.String(), v) }
func getRedeemableBuyout(u address) uint64 { return getTreeU64(&redeemableBuyoutShares, u.String()) }
func setRedeemableBuyout(u address, v uint64) {
	setTreeU64(&redeemableBuyoutShares, u.String(), v)
}

func escrowFeeKey(lockID uint64, tokKey string) string {
	return padLockID(lockID) + ":" + tokKey
}

func addLockEscrowedFee(lockID uint64, tokKey string, amt uint64) {
	if amt == 0 {
		return
	}
	k := escrowFeeKey(lockID, tokKey)
	next, ok := fp.AddU64(getTreeU64(&lockEscrowedFees, k), amt)
	if !ok {
		panic(types.ErrInvalidAmount)
	}
	lockEscrowedFees.Set(k, next)
}

func BalanceOf(owner address) uint64 {
	return getBal(owner)
}

// TransferReceipt transfers unpledged allp_v2 receipt units between addresses (blocked while depositor has pledged shares: ALK-C3).
func TransferReceipt(cur realm, to address, amount uint64) {
	enterNonReentrant()
	defer exitNonReentrant()
	rejectUnexpectedSend(cur)
	if paused {
		panic(types.ErrPaused)
	}
	caller := cur.Previous().Address()
	if !caller.IsValid() || !to.IsValid() || to == selfAddr || to == caller {
		panic(types.ErrInvalidConfig)
	}
	if amount == 0 {
		panic(types.ErrInvalidAmount)
	}
	if getUserPledged(caller) > 0 {
		panic(types.ErrUnauthorized)
	}
	balFrom := getBal(caller)
	if balFrom < amount {
		panic(types.ErrInsufficientLiq)
	}
	balTo, ok := fp.AddU64(getBal(to), amount)
	if !ok {
		panic(types.ErrInvalidAmount)
	}
	setBal(caller, balFrom-amount)
	setBal(to, balTo)

	// Transfer associated seized/redeemable buyout eligibility quotas alongside receipt shares.
	rem := amount
	if sCur := getSeizedHolder(caller); sCur > 0 && rem > 0 {
		mv := fp.MinU64(rem, sCur)
		setSeizedHolder(caller, sCur-mv)
		setSeizedHolder(to, getSeizedHolder(to)+mv)
		rem -= mv
	}
	if rCur := getRedeemableBuyout(caller); rCur > 0 && rem > 0 {
		mv := fp.MinU64(rem, rCur)
		setRedeemableBuyout(caller, rCur-mv)
		setRedeemableBuyout(to, getRedeemableBuyout(to)+mv)
	}

	chain.Emit("AstroLockReceiptTransfer", "from", caller.String(), "to", to.String(), "amount", strconv.FormatUint(amount, 10))
}

// ---------------------------------------------------------------- JSON & Fair-LP Math Helpers

func jsonGetRawValue(src, field string) (string, bool) {
	pat := `"` + field + `":`
	idx := strings.Index(src, pat)
	if idx < 0 {
		return "", false
	}
	rest := src[idx+len(pat):]
	for len(rest) > 0 && (rest[0] == ' ' || rest[0] == '\t') {
		rest = rest[1:]
	}
	if len(rest) == 0 {
		return "", false
	}
	if rest[0] == '"' {
		var out strings.Builder
		escaped := false
		for i := 1; i < len(rest); i++ {
			ch := rest[i]
			if escaped {
				out.WriteByte(ch)
				escaped = false
				continue
			}
			if ch == '\\' {
				escaped = true
				continue
			}
			if ch == '"' {
				return out.String(), true
			}
			out.WriteByte(ch)
		}
		return "", false
	}
	end := 0
	for end < len(rest) {
		ch := rest[end]
		if ch == ',' || ch == '}' || ch == ']' || ch == ' ' || ch == '\n' || ch == '\r' || ch == '\t' {
			break
		}
		end++
	}
	if end == 0 {
		return "", false
	}
	return rest[:end], true
}

func jsonGetString(src, field string) string {
	v, ok := jsonGetRawValue(src, field)
	if !ok {
		return ""
	}
	return v
}

func jsonGetBool(src, field string) bool {
	v, ok := jsonGetRawValue(src, field)
	return ok && v == "true"
}

func jsonGetU64(src, field string) (uint64, bool) {
	v, ok := jsonGetRawValue(src, field)
	if !ok || v == "" {
		return 0, false
	}
	n, err := strconv.ParseUint(v, 10, 64)
	if err != nil {
		return 0, false
	}
	return n, true
}

func jsonGetI64(src, field string) (int64, bool) {
	v, ok := jsonGetRawValue(src, field)
	if !ok || v == "" {
		return 0, false
	}
	n, err := strconv.ParseInt(v, 10, 64)
	if err != nil {
		return 0, false
	}
	return n, true
}

func parseAllAstroSwapPools(poolsJSON string) map[string]poolSnapshot {
	out := make(map[string]poolSnapshot)
	searchFrom := 0
	for {
		idx := strings.Index(poolsJSON[searchFrom:], `"key":"`)
		if idx < 0 {
			break
		}
		objStart := searchFrom + idx
		objEnd := strings.Index(poolsJSON[objStart:], "}")
		if objEnd < 0 {
			break
		}
		chunk := poolsJSON[objStart : objStart+objEnd+1]
		key := jsonGetString(chunk, "key")
		r0, ok0 := jsonGetU64(chunk, "reserve0")
		r1, ok1 := jsonGetU64(chunk, "reserve1")
		tl, okL := jsonGetU64(chunk, "totalLiquidity")
		if key != "" && ok0 && ok1 && okL && tl > 0 {
			out[key] = poolSnapshot{Reserve0: r0, Reserve1: r1, TotalLiquidity: tl}
		}
		searchFrom = objStart + objEnd + 1
	}
	return out
}

func isqrt128Mul(a, b uint64) uint64 {
	if a == 0 || b == 0 {
		return 0
	}
	prod := types_v2.Mul64(a, b)
	lo := uint64(0)
	hi := fp.MaxUint64
	var ans uint64
	for lo <= hi {
		mid := lo + (hi-lo)/2
		sq := types_v2.Mul64(mid, mid)
		cmp := sq.Cmp(prod)
		if cmp <= 0 {
			ans = mid
			if mid == fp.MaxUint64 {
				break
			}
			lo = mid + 1
		} else {
			if mid == 0 {
				break
			}
			hi = mid - 1
		}
	}
	return ans
}

func usd6FromToken(amt uint64, decimals uint8, priceUSD8 uint64) (uint64, bool) {
	if amt == 0 || priceUSD8 == 0 {
		return 0, true
	}
	if decimals <= 17 {
		tenDec, okP := fp.Pow10(decimals)
		if !okP {
			return 0, false
		}
		denom, okD := fp.MulU64(tenDec, 100)
		if !okD {
			return 0, false
		}
		return fp.MulDivDown(amt, priceUSD8, denom)
	}
	if decimals == 18 {
		ten16, _ := fp.Pow10(16)
		q, ok := fp.MulDivDown(amt, priceUSD8, ten16)
		if !ok {
			return 0, false
		}
		return q / 10_000, true
	}
	return 0, false
}

func resolveReadOnlyFeed(feedID string, cache map[string]uint64) (uint64, bool) {
	if feedID == "" {
		return 0, true
	}
	if px, seen := cache[feedID]; seen {
		return px, px > 0
	}
	px, _, stale := oracle_adapter.OracleHandle().GetPriceReadOnly(feedID, feedID)
	if stale || px == 0 || oracle_adapter.OracleHandle().IsSafeMode(feedID) {
		return 0, false
	}
	cache[feedID] = px
	return px, true
}

func resolveVerifiedFeed(cur realm, feedID, obs string, cache map[string]uint64) (uint64, bool) {
	if feedID == "" {
		return 0, true
	}
	if px, seen := cache[feedID]; seen {
		return px, px > 0
	}
	px, ok := oracle_adapter.VerifyFreshSingleFeed(cross(cur), feedID, obs, 0)
	if !ok || px == 0 {
		return 0, false
	}
	cache[feedID] = px
	return px, true
}

func computeFairLPWithHaircut(
	cfg *PoolConfig,
	pool poolSnapshot,
	posLiquidity uint64,
	px0USD8, px1USD8 uint64,
	overrideHaircutBps uint64,
) (uint64, bool) {
	if pool.TotalLiquidity == 0 || posLiquidity == 0 || posLiquidity > pool.TotalLiquidity {
		return 0, false
	}
	amt0, ok0 := fp.MulDivDown(pool.Reserve0, posLiquidity, pool.TotalLiquidity)
	amt1, ok1 := fp.MulDivDown(pool.Reserve1, posLiquidity, pool.TotalLiquidity)
	if !ok0 || !ok1 {
		return 0, false
	}

	var rawValUSD6 uint64
	has0 := cfg.Token0FeedID != ""
	has1 := cfg.Token1FeedID != ""
	switch {
	case has0 && has1:
		v0, okV0 := usd6FromToken(amt0, cfg.Token0Decimals, px0USD8)
		v1, okV1 := usd6FromToken(amt1, cfg.Token1Decimals, px1USD8)
		if !okV0 || !okV1 || v0 == 0 || v1 == 0 {
			return 0, false
		}
		gm := isqrt128Mul(v0, v1)
		v2, ok2 := fp.MulU64(gm, 2)
		if !ok2 {
			return 0, false
		}
		rawValUSD6 = v2
	case has0:
		v0, okV0 := usd6FromToken(amt0, cfg.Token0Decimals, px0USD8)
		if !okV0 || v0 == 0 {
			return 0, false
		}
		rawValUSD6 = v0
	case has1:
		v1, okV1 := usd6FromToken(amt1, cfg.Token1Decimals, px1USD8)
		if !okV1 || v1 == 0 {
			return 0, false
		}
		rawValUSD6 = v1
	default:
		return 0, false
	}

	adj, okH := fp.MulDivDown(rawValUSD6, fp.BpsScale-overrideHaircutBps, fp.BpsScale)
	return adj, okH && adj > 0
}

func computeFairLPValueUSD6(
	cfg *PoolConfig,
	pool poolSnapshot,
	posLiquidity uint64,
	px0USD8, px1USD8 uint64,
) (uint64, bool) {
	return computeFairLPWithHaircut(cfg, pool, posLiquidity, px0USD8, px1USD8, cfg.HaircutBps)
}

func sumPortfolioSplitReadOnly() (uint64, uint64, bool) {
	if len(activeLockIDs) == 0 && buyoutPoolAusd == 0 {
		return 0, 0, true
	}
	cache := make(map[string]uint64)
	var activeSum uint64
	if len(activeLockIDs) > 0 {
		pools := parseAllAstroSwapPools(astroswap.GetPoolsJSON())
		for _, id := range activeLockIDs {
			lv := pledgedLocks.Get(padLockID(id))
			if lv == nil {
				continue
			}
			rec := lv.(*PledgedLock)
			if !rec.Active {
				continue
			}
			cv := poolConfigs.Get(rec.PoolKey)
			if cv == nil {
				return 0, 0, false
			}
			cfg := cv.(*PoolConfig)
			if !cfg.Enabled {
				return 0, 0, false
			}
			ps, okP := pools[rec.PoolKey]
			if !okP {
				return 0, 0, false
			}
			px0, ok0 := resolveReadOnlyFeed(cfg.Token0FeedID, cache)
			px1, ok1 := resolveReadOnlyFeed(cfg.Token1FeedID, cache)
			if !ok0 || !ok1 {
				return 0, 0, false
			}
			v, okV := computeFairLPValueUSD6(cfg, ps, rec.Liquidity, px0, px1)
			if !okV {
				return 0, 0, false
			}
			next, okA := fp.AddU64(activeSum, v)
			if !okA {
				return 0, 0, false
			}
			activeSum = next
		}
	}
	sum := activeSum
	if buyoutPoolAusd > 0 {
		ausdPx, okA := resolveReadOnlyFeed(AusdFeedID, cache)
		if !okA || ausdPx == 0 {
			return 0, 0, false
		}
		bVal, okB := fp.MulDivDown(buyoutPoolAusd, ausdPx, fp.PriceScale)
		if !okB {
			return 0, 0, false
		}
		next, okAdd := fp.AddU64(sum, bVal)
		if !okAdd {
			return 0, 0, false
		}
		sum = next
	}
	return activeSum, sum, true
}

func sumPortfolioValueReadOnly() (uint64, bool) {
	_, total, ok := sumPortfolioSplitReadOnly()
	return total, ok
}

func lookupKeyedObs(packedObs, feedID string) (string, bool) {
	if packedObs == "" || feedID == "" {
		return "", false
	}
	parts := strings.Split(packedObs, ";")
	prefix := feedID + "="
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if strings.HasPrefix(part, prefix) {
			return strings.TrimSpace(part[len(prefix):]), true
		}
	}
	return "", false
}

func resolvePoolFeedObs(cfg *PoolConfig, packedObs, fallbackAusdObs string) (string, string) {
	first, second := splitObsPair(packedObs)
	if cfg.Token0FeedID == AusdFeedID && cfg.Token1FeedID != AusdFeedID {
		if obs1, ok := lookupKeyedObs(packedObs, cfg.Token1FeedID); ok {
			ausdObs := fallbackAusdObs
			if ao, okA := lookupKeyedObs(packedObs, AusdFeedID); okA {
				ausdObs = ao
			}
			return ausdObs, obs1
		}
		ausdObs := second
		if ausdObs == "" {
			ausdObs = fallbackAusdObs
		}
		return ausdObs, first
	}
	if cfg.Token1FeedID == AusdFeedID && cfg.Token0FeedID != AusdFeedID {
		if obs0, ok := lookupKeyedObs(packedObs, cfg.Token0FeedID); ok {
			ausdObs := fallbackAusdObs
			if ao, okA := lookupKeyedObs(packedObs, AusdFeedID); okA {
				ausdObs = ao
			}
			return obs0, ausdObs
		}
		ausdObs := second
		if ausdObs == "" {
			ausdObs = fallbackAusdObs
		}
		return first, ausdObs
	}
	if obs0, ok0 := lookupKeyedObs(packedObs, cfg.Token0FeedID); ok0 {
		if obs1, ok1 := lookupKeyedObs(packedObs, cfg.Token1FeedID); ok1 {
			return obs0, obs1
		}
	}
	if second == "" {
		return first, first
	}
	return first, second
}

func sumActiveLocksValueVerified(cur realm, packedObs, fallbackAusdObs string, cache map[string]uint64) (uint64, bool) {
	if len(activeLockIDs) == 0 {
		return 0, true
	}
	if cache == nil {
		cache = make(map[string]uint64)
	}
	var sum uint64
	pools := parseAllAstroSwapPools(astroswap.GetPoolsJSON())
	for _, id := range activeLockIDs {
		lv := pledgedLocks.Get(padLockID(id))
		if lv == nil {
			continue
		}
		rec := lv.(*PledgedLock)
		if !rec.Active {
			continue
		}
		cv := poolConfigs.Get(rec.PoolKey)
		if cv == nil {
			return 0, false
		}
		cfg := cv.(*PoolConfig)
		if !cfg.Enabled {
			return 0, false
		}
		ps, okP := pools[rec.PoolKey]
		if !okP {
			return 0, false
		}
		obs0, obs1 := resolvePoolFeedObs(cfg, packedObs, fallbackAusdObs)
		px0, ok0 := resolveVerifiedFeed(cur, cfg.Token0FeedID, obs0, cache)
		px1, ok1 := resolveVerifiedFeed(cur, cfg.Token1FeedID, obs1, cache)
		if !ok0 || !ok1 {
			return 0, false
		}
		v, okV := computeFairLPValueUSD6(cfg, ps, rec.Liquidity, px0, px1)
		if !okV {
			return 0, false
		}
		next, okA := fp.AddU64(sum, v)
		if !okA {
			return 0, false
		}
		sum = next
	}
	return sum, true
}

func sumPortfolioSplitVerified(cur realm, packedObs, fallbackAusdObs string, cache map[string]uint64) (uint64, uint64, bool) {
	if len(activeLockIDs) == 0 && buyoutPoolAusd == 0 {
		return 0, 0, true
	}
	if cache == nil {
		cache = make(map[string]uint64)
	}
	activeSum, okLocks := sumActiveLocksValueVerified(cur, packedObs, fallbackAusdObs, cache)
	if !okLocks {
		return 0, 0, false
	}
	sum := activeSum
	if buyoutPoolAusd > 0 {
		ausdObs := fallbackAusdObs
		if ao, okA := lookupKeyedObs(packedObs, AusdFeedID); okA {
			ausdObs = ao
		} else if ausdObs == "" {
			_, second := splitObsPair(packedObs)
			ausdObs = second
		}
		ausdPx, okA := resolveVerifiedFeed(cur, AusdFeedID, ausdObs, cache)
		if !okA || ausdPx == 0 {
			return 0, 0, false
		}
		bVal, okB := fp.MulDivDown(buyoutPoolAusd, ausdPx, fp.PriceScale)
		if !okB {
			return 0, 0, false
		}
		next, okAdd := fp.AddU64(sum, bVal)
		if !okAdd {
			return 0, 0, false
		}
		sum = next
	}
	return activeSum, sum, true
}

func sumPortfolioValueVerified(cur realm, packedObs, fallbackAusdObs string, cache map[string]uint64) (uint64, bool) {
	_, total, ok := sumPortfolioSplitVerified(cur, packedObs, fallbackAusdObs, cache)
	return total, ok
}

// ---------------------------------------------------------------- Lock Custody Lifecycle

// ReservePledge commits the caller as the exclusive pledger of lockID before they call
// astrolock.TransferLockOwnership(lockID, adp_astrolock_v2.Address()), eliminating any front-run window.
func ReservePledge(cur realm, lockID uint64) {
	enterNonReentrant()
	defer exitNonReentrant()
	rejectUnexpectedSend(cur)
	if paused {
		panic(types.ErrPaused)
	}
	caller := cur.Previous().Address()
	if !caller.IsValid() || caller == selfAddr {
		panic(types.ErrInvalidConfig)
	}
	if len(activeLockIDs) >= MaxPledgedLocks {
		panic(ErrTooManyLocks)
	}
	pkey := padLockID(lockID)
	if old := pledgedLocks.Get(pkey); old != nil && old.(*PledgedLock).Active {
		panic(ErrAlreadyPledged)
	}

	lockJSON := astrolock.GetLockJSON(lockID)
	if jsonGetBool(lockJSON, "burned") {
		panic(ErrBurnedLock)
	}
	if jsonGetBool(lockJSON, "infiniteLock") || jsonGetString(lockJSON, "status") == "infinite" {
		panic(ErrInvalidLock)
	}
	now := time.Now().Unix()
	if unlockAt, okU := jsonGetI64(lockJSON, "unlockAt"); okU && unlockAt > now && unlockAt-now > MaxRemainingLockSec {
		panic(ErrExcessLockDur)
	}
	if cooldown, okCd := jsonGetI64(lockJSON, "cooldownSeconds"); okCd && cooldown > MaxRemainingLockSec {
		panic(ErrExcessLockDur)
	}
	if jsonGetString(lockJSON, "kind") != "lp_nft" ||
		jsonGetBool(lockJSON, "withdrawn") ||
		jsonGetString(lockJSON, "owner") != caller.String() ||
		jsonGetString(lockJSON, "adapterId") != "astroswap" {
		panic(ErrInvalidLock)
	}
	pendingPledgers.Set(pkey, caller)
	chain.Emit("AstroLockPledgeReserved", "lock_id", strconv.FormatUint(lockID, 10), "depositor", caller.String())
}

// CancelReservePledge clears a pending reservation ONLY while ownership is still with the original owner.
func CancelReservePledge(cur realm, lockID uint64) {
	enterNonReentrant()
	defer exitNonReentrant()
	rejectUnexpectedSend(cur)
	caller := cur.Previous().Address()
	pkey := padLockID(lockID)
	rv := pendingPledgers.Get(pkey)
	if rv == nil {
		panic(ErrNotReserved)
	}
	reserver := rv.(address)
	if caller != reserver && caller != admin {
		panic(types.ErrUnauthorized)
	}
	lockJSON := astrolock.GetLockJSON(lockID)
	if jsonGetString(lockJSON, "owner") == selfAddr.String() {
		panic(ErrInvalidLock)
	}
	pendingPledgers.Remove(pkey)
	chain.Emit("AstroLockPledgeCancelled", "lock_id", strconv.FormatUint(lockID, 10), "caller", caller.String())
}

// ReclaimUnpledgedLock lets a reserving depositor (or admin if unreserved) recover an LP lock NFT
// already transferred to selfAddr before PledgeLock completed.
func ReclaimUnpledgedLock(cur realm, lockID uint64) {
	enterNonReentrant()
	defer exitNonReentrant()
	rejectUnexpectedSend(cur)
	caller := cur.Previous().Address()
	pkey := padLockID(lockID)
	if old := pledgedLocks.Get(pkey); old != nil && old.(*PledgedLock).Active {
		panic(ErrAlreadyPledged)
	}
	lockJSON := astrolock.GetLockJSON(lockID)
	if jsonGetBool(lockJSON, "withdrawn") || jsonGetString(lockJSON, "owner") != selfAddr.String() {
		panic(ErrInvalidLock)
	}
	var recipient address
	if rv := pendingPledgers.Get(pkey); rv != nil {
		reserver := rv.(address)
		if caller != reserver && caller != admin {
			panic(types.ErrUnauthorized)
		}
		recipient = reserver
	} else {
		assertAdmin(cur)
		recipient = caller
	}
	pendingPledgers.Remove(pkey)
	astrolock.TransferLockOwnership(cross(cur), lockID, recipient)
	chain.Emit("AstroLockUnpledgedReclaimed", "lock_id", strconv.FormatUint(lockID, 10), "to", recipient.String())
}

// RescueUnpledgedLock lets admin recover an unpledged lock mistakenly transferred directly without PledgeLock.
func RescueUnpledgedLock(cur realm, lockID uint64, to address) {
	assertAdmin(cur)
	enterNonReentrant()
	defer exitNonReentrant()
	rejectUnexpectedSend(cur)
	if !to.IsValid() || to == selfAddr {
		panic(types.ErrInvalidConfig)
	}
	pkey := padLockID(lockID)
	if old := pledgedLocks.Get(pkey); old != nil && old.(*PledgedLock).Active {
		panic(ErrAlreadyPledged)
	}
	if pendingPledgers.Get(pkey) != nil {
		panic(ErrAlreadyPledged)
	}
	lockJSON := astrolock.GetLockJSON(lockID)
	if jsonGetBool(lockJSON, "withdrawn") || jsonGetString(lockJSON, "owner") != selfAddr.String() {
		panic(ErrInvalidLock)
	}
	pendingPledgers.Remove(pkey)
	astrolock.TransferLockOwnership(cross(cur), lockID, to)
	chain.Emit("AstroLockUnpledgedRescued", "lock_id", strconv.FormatUint(lockID, 10), "to", to.String())
}

// PledgeLock finalizes custody of a reserved AstroLock LP position NFT after the borrower calls
// astrolock.TransferLockOwnership(lockID, adp_astrolock_v2.Address()), ensures FeeRecipient == selfAddr,
// and mints proportional "allp" receipt collateral units to the reserving caller.
func PledgeLock(cur realm, lockID uint64, packedObs string) uint64 {
	enterNonReentrant()
	defer exitNonReentrant()
	rejectUnexpectedSend(cur)
	if paused {
		panic(types.ErrPaused)
	}
	caller := cur.Previous().Address()
	if !caller.IsValid() || caller == selfAddr {
		panic(types.ErrInvalidConfig)
	}
	if len(activeLockIDs) >= MaxPledgedLocks {
		panic(ErrTooManyLocks)
	}
	pkey := padLockID(lockID)
	if old := pledgedLocks.Get(pkey); old != nil && old.(*PledgedLock).Active {
		panic(ErrAlreadyPledged)
	}
	rv := pendingPledgers.Get(pkey)
	if rv == nil || rv.(address) != caller {
		panic(ErrNotReserved)
	}

	cache := make(map[string]uint64)
	preActiveUSD6, okPre := sumActiveLocksValueVerified(cur, packedObs, "", cache)
	if !okPre {
		panic(types.ErrStalePrice)
	}

	lockJSON := astrolock.GetLockJSON(lockID)
	if jsonGetBool(lockJSON, "burned") {
		panic(ErrBurnedLock)
	}
	if jsonGetBool(lockJSON, "infiniteLock") || jsonGetString(lockJSON, "status") == "infinite" {
		panic(ErrInvalidLock)
	}
	now := time.Now().Unix()
	if unlockAt, okU := jsonGetI64(lockJSON, "unlockAt"); okU && unlockAt > now && unlockAt-now > MaxRemainingLockSec {
		panic(ErrExcessLockDur)
	}
	if cooldown, okCd := jsonGetI64(lockJSON, "cooldownSeconds"); okCd && cooldown > MaxRemainingLockSec {
		panic(ErrExcessLockDur)
	}
	if jsonGetString(lockJSON, "kind") != "lp_nft" ||
		jsonGetBool(lockJSON, "withdrawn") ||
		jsonGetString(lockJSON, "owner") != selfAddr.String() ||
		jsonGetString(lockJSON, "adapterId") != "astroswap" {
		panic(ErrInvalidLock)
	}
	poolKey := jsonGetString(lockJSON, "poolKey")
	tokenID := jsonGetString(lockJSON, "tokenId")
	liq, okLiq := jsonGetU64(lockJSON, "liquidity")
	if poolKey == "" || tokenID == "" || !okLiq || liq == 0 {
		panic(ErrInvalidLock)
	}

	cv := poolConfigs.Get(poolKey)
	if cv == nil {
		panic(ErrPoolNotEnabled)
	}
	cfg := cv.(*PoolConfig)
	if !cfg.Enabled || !cfg.PledgeEnabled {
		panic(ErrPoolNotEnabled)
	}

	pools := parseAllAstroSwapPools(astroswap.GetPoolsJSON())
	ps, okP := pools[poolKey]
	if !okP {
		panic(ErrPoolNotEnabled)
	}

	obs0, obs1 := resolvePoolFeedObs(cfg, packedObs, "")
	px0, ok0 := resolveVerifiedFeed(cur, cfg.Token0FeedID, obs0, cache)
	px1, ok1 := resolveVerifiedFeed(cur, cfg.Token1FeedID, obs1, cache)
	if !ok0 || !ok1 {
		panic(types.ErrStalePrice)
	}
	lockValUSD6, okVal := computeFairLPValueUSD6(cfg, ps, liq, px0, px1)
	if !okVal || lockValUSD6 < minPledgeUSD6 {
		panic(types.ErrInvalidAmount)
	}
	if cfg.MaxCreditUSD6 > 0 {
		var poolUSD6 uint64
		for _, id := range activeLockIDs {
			r := pledgedLocks.Get(padLockID(id)).(*PledgedLock)
			if r.Active && r.PoolKey == poolKey {
				v, okV := computeFairLPValueUSD6(cfg, ps, r.Liquidity, px0, px1)
				if okV {
					poolUSD6 += v
				}
			}
		}
		nextPool, okCap := fp.AddU64(poolUSD6, lockValUSD6)
		if !okCap || nextPool > cfg.MaxCreditUSD6 {
			panic(ErrPledgeCap)
		}
	}

	if jsonGetString(lockJSON, "feeRecipient") != selfAddr.String() {
		astrolock.SetFeeRecipient(cross(cur), lockID, selfAddr)
	}
	pendingPledgers.Remove(pkey)

	activeShares := fp.SatSubU64(totalSupply, buyoutPoolShares)
	var mintedShares uint64
	if activeShares == 0 || preActiveUSD6 == 0 {
		mintedShares = lockValUSD6
	} else {
		var okM bool
		mintedShares, okM = fp.MulDivDown(lockValUSD6, activeShares, preActiveUSD6)
		if !okM || mintedShares == 0 {
			panic(types.ErrZeroShares)
		}
	}

	nextSup, okS := fp.AddU64(totalSupply, mintedShares)
	nextBal, okB := fp.AddU64(getBal(caller), mintedShares)
	nextPledged, okUP := fp.AddU64(getUserPledged(caller), mintedShares)
	if !okS || !okB || !okUP {
		panic(types.ErrInvalidAmount)
	}
	totalSupply = nextSup
	setBal(caller, nextBal)
	setUserPledged(caller, nextPledged)
	if poolKey == primaryPoolKey {
		nextLiq, okL := fp.AddU64(totalActiveLiquidity, liq)
		if !okL {
			panic(types.ErrInvalidAmount)
		}
		totalActiveLiquidity = nextLiq
	}

	rec := &PledgedLock{
		LockID:    lockID,
		PoolKey:   poolKey,
		TokenID:   tokenID,
		Liquidity: liq,
		Depositor: caller,
		Shares:    mintedShares,
		PledgedAt: time.Now().Unix(),
		Active:    true,
	}
	pledgedLocks.Set(pkey, rec)
	activeLockIDs = append(activeLockIDs, lockID)

	chain.Emit(
		"AstroLockPledged",
		"lock_id", strconv.FormatUint(lockID, 10),
		"depositor", caller.String(),
		"pool_key", poolKey,
		"shares", strconv.FormatUint(mintedShares, 10),
		"val_usd6", strconv.FormatUint(lockValUSD6, 10),
	)
	return mintedShares
}

func removeActiveLockID(lockID uint64) {
	next := make([]uint64, 0, len(activeLockIDs))
	for _, id := range activeLockIDs {
		if id != lockID {
			next = append(next, id)
		}
	}
	activeLockIDs = next
}

// UnpledgeLock burns caller's "allp" receipt shares and returns AstroLock NFT ownership to caller
// WITHOUT ever unlocking or removing the underlying LP liquidity inside AstroLock.
func UnpledgeLock(cur realm, lockID uint64) {
	releaseLockInternal(cur, lockID)
}

// ClaimLock allows a liquidator (or any consolidated holder of rec.Shares after depositor loss)
// to claim the underlying locked AstroLock position NFT non-destructively.
func ClaimLock(cur realm, lockID uint64) {
	releaseLockInternal(cur, lockID)
}

func verifyLockSeized(rec *PledgedLock, allowPartial bool) {
	if allowPartial && rec.Seized {
		return
	}
	if boundMarketID == "" {
		panic(ErrBorrowerSolvent)
	}
	depFootprint := getBal(rec.Depositor)
	depPos := core_v1.GetPosition(boundMarketID, rec.Depositor)
	added, okF := fp.AddU64(depFootprint, depPos.Collateral)
	if okF {
		depFootprint = added
	}
	if need, okN := fp.AddU64(depFootprint, rec.Shares); okN && need > getUserPledged(rec.Depositor) {
		panic(ErrBorrowerSolvent)
	} else if !okN {
		panic(types.ErrInvalidAmount)
	}
	rec.Seized = true
	if rec.SeizedAt == 0 {
		rec.SeizedAt = time.Now().Unix()
	}
}

func sweepUnclaimedFeesToDepositor(cur realm, lockID uint64, poolKey string, depositor address) {
	if cv := poolConfigs.Get(poolKey); cv != nil {
		cfg := cv.(*PoolConfig)
		pre0 := safeTokBalance(cfg.Token0Key, selfAddr)
		pre1 := safeTokBalance(cfg.Token1Key, selfAddr)
		astrolock.CollectLPFees(cross(cur), lockID)
		post0 := safeTokBalance(cfg.Token0Key, selfAddr)
		post1 := safeTokBalance(cfg.Token1Key, selfAddr)
		if d0 := fp.SatSubU64(post0, pre0); d0 > 0 {
			grc20reg.Transfer(0, cur, cfg.Token0Key, depositor, mustInt64(d0))
		}
		if cfg.Token1Key != cfg.Token0Key {
			if d1 := fp.SatSubU64(post1, pre1); d1 > 0 {
				grc20reg.Transfer(0, cur, cfg.Token1Key, depositor, mustInt64(d1))
			}
		}
	}
}

func releaseLockInternal(cur realm, lockID uint64) {
	enterNonReentrant()
	defer exitNonReentrant()
	rejectUnexpectedSend(cur)
	if paused {
		panic(types.ErrPaused)
	}
	caller := cur.Previous().Address()
	if !caller.IsValid() || caller == selfAddr {
		panic(types.ErrInvalidConfig)
	}

	pkey := padLockID(lockID)
	v := pledgedLocks.Get(pkey)
	if v == nil {
		panic(ErrLockNotPledged)
	}
	rec := v.(*PledgedLock)
	if !rec.Active {
		panic(ErrLockNotPledged)
	}

	balCaller := getBal(caller)
	if balCaller < rec.Shares {
		panic(types.ErrInsufficientLiq)
	}

	// P0-4 Security guard: another user may claim Depositor's lock ONLY after Depositor's
	// aggregate allp_v2 footprint (wallet + core_v1 collateral) fell by at least this lock's full share count.
	if caller != rec.Depositor {
		verifyLockSeized(rec, false)
	}

	// P0-4 Fee-theft protection: sweep any unclaimed LP trading fees directly to original rec.Depositor
	// BEFORE transferring NFT ownership to caller.
	sweepUnclaimedFeesToDepositor(cur, lockID, rec.PoolKey, rec.Depositor)

	setBal(caller, balCaller-rec.Shares)
	totalSupply -= rec.Shares
	if rec.PoolKey == primaryPoolKey {
		totalActiveLiquidity = fp.SatSubU64(totalActiveLiquidity, rec.Liquidity)
	}
	if caller != rec.Depositor {
		if sd := getSeizedDeficit(rec.Depositor); sd > 0 {
			setSeizedDeficit(rec.Depositor, fp.SatSubU64(sd, rec.Shares))
		}
		if sh := getSeizedHolder(caller); sh > 0 {
			setSeizedHolder(caller, fp.SatSubU64(sh, rec.Shares))
		}
	}
	depPledged := getUserPledged(rec.Depositor)
	setUserPledged(rec.Depositor, fp.SatSubU64(depPledged, rec.Shares))
	rec.Active = false
	removeActiveLockID(lockID)

	astrolock.TransferLockOwnership(cross(cur), lockID, caller)

	chain.Emit(
		"AstroLockReleased",
		"lock_id", strconv.FormatUint(lockID, 10),
		"recipient", caller.String(),
		"shares", strconv.FormatUint(rec.Shares, 10),
	)
}

// BuyoutSeizedLock solves partial-liquidation ClaimLock deadlocks when no single holder holds rec.Shares:
// anyone buys a seized lock via Dutch auction between unhaircut and haircut Fair-LP USD value (paid in aUSD),
// while the aUSD proceeds back RedeemBuyoutAusd pro-rata for seized liquidators and residual depositor shares.
func BuyoutSeizedLock(cur realm, lockID uint64, maxAusdPay uint64, packedObs string) uint64 {
	enterNonReentrant()
	defer exitNonReentrant()
	rejectUnexpectedSend(cur)
	if paused {
		panic(types.ErrPaused)
	}
	if strings.TrimSpace(packedObs) == "" {
		panic(types.ErrStalePrice)
	}
	caller := cur.Previous().Address()
	if !caller.IsValid() || caller == selfAddr {
		panic(types.ErrInvalidConfig)
	}

	pkey := padLockID(lockID)
	v := pledgedLocks.Get(pkey)
	if v == nil {
		panic(ErrLockNotPledged)
	}
	rec := v.(*PledgedLock)
	if !rec.Active {
		panic(ErrLockNotPledged)
	}
	verifyLockSeized(rec, true)

	cv := poolConfigs.Get(rec.PoolKey)
	if cv == nil || !cv.(*PoolConfig).Enabled {
		panic(ErrPoolNotEnabled)
	}
	cfg := cv.(*PoolConfig)
	pools := parseAllAstroSwapPools(astroswap.GetPoolsJSON())
	ps, okP := pools[rec.PoolKey]
	if !okP {
		panic(ErrPoolNotEnabled)
	}

	cache := make(map[string]uint64)
	obs0, obs1 := resolvePoolFeedObs(cfg, packedObs, "")
	px0, ok0 := resolveVerifiedFeed(cur, cfg.Token0FeedID, obs0, cache)
	px1, ok1 := resolveVerifiedFeed(cur, cfg.Token1FeedID, obs1, cache)
	if !ok0 || !ok1 {
		panic(types.ErrStalePrice)
	}
	ausdObs, okKO := lookupKeyedObs(packedObs, AusdFeedID)
	if !okKO {
		_, ausdObs = splitObsPair(packedObs)
	}
	ausdPx, okA := resolveVerifiedFeed(cur, AusdFeedID, ausdObs, cache)
	if !okA || ausdPx == 0 {
		panic(types.ErrStalePrice)
	}

	floorUSD6, okF := computeFairLPValueUSD6(cfg, ps, rec.Liquidity, px0, px1)
	unhaircutUSD6, okU := computeFairLPWithHaircut(cfg, ps, rec.Liquidity, px0, px1, 0)
	if !okF || floorUSD6 == 0 || !okU || unhaircutUSD6 < floorUSD6 {
		panic(types.ErrInvalidAmount)
	}
	now := time.Now().Unix()
	elapsed := uint64(0)
	if rec.SeizedAt > 0 && now > rec.SeizedAt {
		elapsed = uint64(now - rec.SeizedAt)
		if elapsed > uint64(DefaultBuyoutAuctionSec) {
			elapsed = uint64(DefaultBuyoutAuctionSec)
		}
	}
	discount, okDisc := fp.MulDivDown(unhaircutUSD6-floorUSD6, elapsed, uint64(DefaultBuyoutAuctionSec))
	if !okDisc {
		discount = 0
	}
	lpValUSD6 := unhaircutUSD6 - discount

	ausdPay, okC := math.CollateralValueInLoanUp(lpValUSD6, fp.PriceScale, ausdPx, 6, 6)
	if !okC || ausdPay == 0 || (maxAusdPay > 0 && ausdPay > maxAusdPay) {
		panic(types.ErrSlippageExceeded)
	}

	tok := grc20reg.MustGet(ausd.RegistryKey)
	pre := tok.BalanceOf(selfAddr)
	grc20reg.TransferFrom(0, cur, ausd.RegistryKey, caller, selfAddr, mustInt64(ausdPay))
	post := tok.BalanceOf(selfAddr)
	if post < pre || uint64(post-pre) != ausdPay {
		panic(types.ErrInvalidAmount)
	}

	sweepUnclaimedFeesToDepositor(cur, lockID, rec.PoolKey, rec.Depositor)

	nextPoolAusd, okPA := fp.AddU64(buyoutPoolAusd, ausdPay)
	nextPoolSh, okPS := fp.AddU64(buyoutPoolShares, rec.Shares)
	if !okPA || !okPS {
		panic(types.ErrInvalidAmount)
	}
	buyoutPoolAusd = nextPoolAusd
	buyoutPoolShares = nextPoolSh
	if rec.PoolKey == primaryPoolKey {
		totalActiveLiquidity = fp.SatSubU64(totalActiveLiquidity, rec.Liquidity)
	}

	curDef := getSeizedDeficit(rec.Depositor)
	seizedPart := fp.MinU64(rec.Shares, curDef)
	setSeizedDeficit(rec.Depositor, curDef-seizedPart)
	residual := rec.Shares - seizedPart
	if residual > 0 {
		setRedeemableBuyout(rec.Depositor, getRedeemableBuyout(rec.Depositor)+residual)
	}

	depPledged := getUserPledged(rec.Depositor)
	setUserPledged(rec.Depositor, fp.SatSubU64(depPledged, rec.Shares))
	rec.Active = false
	removeActiveLockID(lockID)

	astrolock.TransferLockOwnership(cross(cur), lockID, caller)

	chain.Emit(
		"AstroLockSeizedBuyout",
		"lock_id", strconv.FormatUint(lockID, 10),
		"buyer", caller.String(),
		"ausd_paid", strconv.FormatUint(ausdPay, 10),
		"shares_backed", strconv.FormatUint(rec.Shares, 10),
	)
	return ausdPay
}

// RedeemBuyoutAusd burns ALLP_V2 receipt shares pro-rata against aUSD buyout proceeds.
// Only holders with seizedHolderBal or redeemableBuyoutShares quota may redeem (ALK-C2).
func RedeemBuyoutAusd(cur realm, shares uint64) uint64 {
	enterNonReentrant()
	defer exitNonReentrant()
	rejectUnexpectedSend(cur)
	if paused {
		panic(types.ErrPaused)
	}
	caller := cur.Previous().Address()
	if !caller.IsValid() || caller == selfAddr {
		panic(types.ErrInvalidConfig)
	}
	if shares == 0 || buyoutPoolShares == 0 || buyoutPoolAusd == 0 || shares > buyoutPoolShares {
		panic(types.ErrInvalidAmount)
	}
	allowed := getSeizedHolder(caller) + getRedeemableBuyout(caller)
	if shares > allowed {
		panic(types.ErrUnauthorized)
	}
	bal := getBal(caller)
	if bal < shares {
		panic(types.ErrInsufficientLiq)
	}
	ausdOut, ok := fp.MulDivDown(shares, buyoutPoolAusd, buyoutPoolShares)
	if !ok || ausdOut == 0 {
		panic(types.ErrZeroAssets)
	}

	rem := shares
	if sCur := getSeizedHolder(caller); sCur > 0 && rem > 0 {
		d := fp.MinU64(rem, sCur)
		setSeizedHolder(caller, sCur-d)
		rem -= d
	}
	if rCur := getRedeemableBuyout(caller); rCur > 0 && rem > 0 {
		d := fp.MinU64(rem, rCur)
		setRedeemableBuyout(caller, rCur-d)
	}

	setBal(caller, bal-shares)
	totalSupply -= shares
	buyoutPoolShares -= shares
	buyoutPoolAusd -= ausdOut
	grc20reg.Transfer(0, cur, ausd.RegistryKey, caller, mustInt64(ausdOut))

	chain.Emit(
		"AstroLockBuyoutRedeemed",
		"caller", caller.String(),
		"shares", strconv.FormatUint(shares, 10),
		"ausd_out", strconv.FormatUint(ausdOut, 10),
	)
	return ausdOut
}

// ---------------------------------------------------------------- Self-Repaying Fee Harvest

func safeTokBalance(tokKey string, addr address) uint64 {
	t := grc20reg.Get(tokKey)
	if t == nil {
		return 0
	}
	b := t.BalanceOf(addr)
	if b <= 0 {
		return 0
	}
	return uint64(b)
}

func routeCollectedLegToAusd(
	cur realm,
	lockID uint64,
	tokKey string,
	deskAssetID string,
	feedID string,
	amount uint64,
	packedObs string,
) uint64 {
	if amount == 0 {
		return 0
	}
	if tokKey == ausd.RegistryKey {
		return amount
	}
	var swapped uint64
	var out uint64
	if deskAssetID != "" && !swap_desk_v2.IsPaused() && swap_desk_v2.IsCallerAuthorized(selfAddr) {
		if strings.TrimSpace(packedObs) == "" {
			panic(types.ErrStalePrice)
		}
		qOut, okQ := swap_desk_v2.QuoteAssetToAusd(deskAssetID, amount)
		if okQ && qOut > 0 {
			deskAusd := safeTokBalance(ausd.RegistryKey, swap_desk_v2.Address())
			feedOk := feedID == "" || !oracle_adapter.OracleHandle().IsSafeMode(feedID)
			if feedOk && !oracle_adapter.OracleHandle().IsSafeMode(AusdFeedID) && deskAusd > 0 {
				swapAmt := amount
				expectOut := qOut
				if deskAusd < qOut {
					scaled, okS := fp.MulDivDown(amount, deskAusd, qOut)
					if okS && scaled > 0 {
						swapAmt = scaled
						expectOut = deskAusd
					} else {
						swapAmt = 0
					}
				}
				if swapAmt > 0 {
					minAusdOut := fp.MaxU64(1, expectOut*95/100)
					grc20reg.Approve(0, cur, tokKey, swap_desk_v2.Address(), mustInt64(swapAmt))
					out = swap_desk_v2.SwapAssetToAusd(cross(cur), deskAssetID, swapAmt, minAusdOut, packedObs)
					grc20reg.Approve(0, cur, tokKey, swap_desk_v2.Address(), 0)
					swapped = swapAmt
				}
			}
		}
	}
	if rem := fp.SatSubU64(amount, swapped); rem > 0 {
		addLockEscrowedFee(lockID, tokKey, rem)
	}
	return out
}

// ClaimEscrowedFees lets a debt-free depositor claim non-swapped or surplus harvested fees held in escrow.
func ClaimEscrowedFees(cur realm, lockID uint64, tokKey string) uint64 {
	enterNonReentrant()
	defer exitNonReentrant()
	rejectUnexpectedSend(cur)
	if paused {
		panic(types.ErrPaused)
	}
	caller := cur.Previous().Address()
	lv := pledgedLocks.Get(padLockID(lockID))
	if lv == nil {
		panic(ErrLockNotPledged)
	}
	rec := lv.(*PledgedLock)
	if caller != rec.Depositor {
		panic(types.ErrUnauthorized)
	}
	if boundMarketID != "" && rec.Active {
		if pos := core_v1.GetPosition(boundMarketID, rec.Depositor); pos.BorrowShares > 0 {
			panic(types.ErrUnauthorized)
		}
	}
	k := escrowFeeKey(lockID, tokKey)
	amt := getTreeU64(&lockEscrowedFees, k)
	if amt == 0 {
		panic(ErrNoEscrowFees)
	}
	lockEscrowedFees.Remove(k)
	grc20reg.Transfer(0, cur, tokKey, rec.Depositor, mustInt64(amt))
	return amt
}

// HarvestAndRepay collects real LP swap fees from AstroLock, swaps non-aUSD legs via swap_desk_v2,
// takes optional protocol/keeper cuts (capped to actual borrow debt), and repays the depositor's active AstroLend aUSD borrow.
func HarvestAndRepay(cur realm, lockID uint64, marketID string, packedObs string) uint64 {
	enterNonReentrant()
	defer exitNonReentrant()
	rejectUnexpectedSend(cur)
	if paused {
		panic(types.ErrPaused)
	}
	caller := cur.Previous().Address()
	if !caller.IsValid() {
		panic(types.ErrInvalidConfig)
	}

	if marketID == "" {
		marketID = boundMarketID
	}
	if marketID == "" {
		panic(types.ErrMarketNotFound)
	}
	mParams, _, okM := core_v1.GetMarket(marketID)
	if !okM || mParams.LoanKind != types.AssetGRC20 || mParams.LoanTokenKey != ausd.RegistryKey ||
		mParams.CollKind != types.AssetCustomAdapter || mParams.CollTokenKey != AdapterID {
		panic(types.ErrInvalidConfig)
	}

	v := pledgedLocks.Get(padLockID(lockID))
	if v == nil {
		panic(ErrLockNotPledged)
	}
	rec := v.(*PledgedLock)
	if !rec.Active {
		panic(ErrLockNotPledged)
	}
	now := time.Now().Unix()
	if harvestCooldownSec > 0 && rec.LastHarvestAt > 0 && now < rec.LastHarvestAt+harvestCooldownSec {
		panic(ErrHarvestCooldown)
	}
	if posCheck := core_v1.GetPosition(marketID, rec.Depositor); posCheck.BorrowShares == 0 {
		panic(types.ErrInvalidConfig)
	}
	cfg := poolConfigs.Get(rec.PoolKey).(*PoolConfig)

	pre0 := safeTokBalance(cfg.Token0Key, selfAddr)
	pre1 := safeTokBalance(cfg.Token1Key, selfAddr)

	astrolock.CollectLPFees(cross(cur), lockID)

	post0 := safeTokBalance(cfg.Token0Key, selfAddr)
	post1 := safeTokBalance(cfg.Token1Key, selfAddr)
	delta0 := fp.SatSubU64(post0, pre0)
	delta1 := fp.SatSubU64(post1, pre1)

	var harvestedAusd uint64
	if cfg.Token0Key == cfg.Token1Key {
		harvestedAusd += routeCollectedLegToAusd(cur, lockID, cfg.Token0Key, cfg.Token0DeskAssetID, cfg.Token0FeedID, delta0, packedObs)
	} else {
		harvestedAusd += routeCollectedLegToAusd(cur, lockID, cfg.Token0Key, cfg.Token0DeskAssetID, cfg.Token0FeedID, delta0, packedObs)
		harvestedAusd += routeCollectedLegToAusd(cur, lockID, cfg.Token1Key, cfg.Token1DeskAssetID, cfg.Token1FeedID, delta1, packedObs)
	}

	if harvestedAusd == 0 {
		return 0
	}

	core_v1.AccrueInterest(cross(cur), marketID)
	_, mState, _ := core_v1.GetMarket(marketID)
	pos := core_v1.GetPosition(marketID, rec.Depositor)
	var curDebt uint64
	if pos.BorrowShares > 0 {
		if pos.BorrowShares == mState.TotalBorrowShares {
			curDebt = mState.TotalBorrowAssets
		} else {
			var okD bool
			curDebt, okD = math.ToAssetsUp(pos.BorrowShares, mState.TotalBorrowAssets, mState.TotalBorrowShares)
			if !okD {
				curDebt = harvestedAusd
			}
		}
	}
	billableAusd := fp.MinU64(harvestedAusd, curDebt)

	var protoCut, keeperCut uint64
	if billableAusd > 0 && harvestFeeBps > 0 && feeRecipient.IsValid() && feeRecipient != selfAddr {
		protoCut, _ = fp.MulDivDown(billableAusd, harvestFeeBps, fp.BpsScale)
	}
	if billableAusd > 0 && keeperBountyBps > 0 && caller != rec.Depositor && caller != selfAddr {
		keeperCut, _ = fp.MulDivDown(billableAusd, keeperBountyBps, fp.BpsScale)
	}
	repayBudget := fp.SatSubU64(harvestedAusd, protoCut+keeperCut)
	if pos.BorrowShares > 0 {
		if repayBudget == 0 {
			panic(ErrSubDustHarvest)
		}
		if repayBudget < curDebt {
			repayShares, okSh := math.ToSharesDown(repayBudget, mState.TotalBorrowAssets, mState.TotalBorrowShares)
			if !okSh || repayShares == 0 {
				panic(ErrSubDustHarvest)
			}
		}
	}

	if protoCut > 0 {
		grc20reg.Transfer(0, cur, ausd.RegistryKey, feeRecipient, mustInt64(protoCut))
	}
	if keeperCut > 0 {
		grc20reg.Transfer(0, cur, ausd.RegistryKey, caller, mustInt64(keeperCut))
	}

	var repaid uint64
	if repayBudget > 0 {
		if pos.BorrowShares > 0 {
			if repayBudget >= curDebt {
				approveCap := curDebt + 1
				if approveCap > repayBudget {
					approveCap = repayBudget
				}
				grc20reg.Approve(0, cur, ausd.RegistryKey, core_v1.Address(), mustInt64(approveCap))
				rAssets, _ := core_v1.Repay(cross(cur), marketID, 0, pos.BorrowShares, rec.Depositor)
				grc20reg.Approve(0, cur, ausd.RegistryKey, core_v1.Address(), 0)
				repaid = rAssets
				if surplus := fp.SatSubU64(repayBudget, repaid); surplus > 0 {
					posAfter := core_v1.GetPosition(marketID, rec.Depositor)
					if posAfter.BorrowShares == 0 {
						grc20reg.Transfer(0, cur, ausd.RegistryKey, rec.Depositor, mustInt64(surplus))
					} else {
						addLockEscrowedFee(lockID, ausd.RegistryKey, surplus)
					}
				}
			} else {
				grc20reg.Approve(0, cur, ausd.RegistryKey, core_v1.Address(), mustInt64(repayBudget))
				rAssets, _ := core_v1.Repay(cross(cur), marketID, repayBudget, 0, rec.Depositor)
				grc20reg.Approve(0, cur, ausd.RegistryKey, core_v1.Address(), 0)
				repaid = rAssets
			}
		} else {
			grc20reg.Transfer(0, cur, ausd.RegistryKey, rec.Depositor, mustInt64(repayBudget))
		}
	}

	rec.HarvestCount++
	rec.LastHarvestAt = now
	rec.TotalFeesRepaidAusd += repaid
	totalRepaidAusd += repaid
	totalHarvests++

	chain.Emit(
		"AstroLockHarvestRepaid",
		"lock_id", strconv.FormatUint(lockID, 10),
		"market_id", marketID,
		"borrower", rec.Depositor.String(),
		"harvested_ausd", strconv.FormatUint(harvestedAusd, 10),
		"repaid_ausd", strconv.FormatUint(repaid, 10),
	)
	return repaid
}

// ---------------------------------------------------------------- AssetAdapter ("allp")

func (a *astroLockAdapter) AssetID() string { return AdapterID }
func (a *astroLockAdapter) Decimals() uint8 { return ReceiptDecimals }

func (a *astroLockAdapter) BalanceOf(owner address) uint64 {
	return getBal(owner)
}

func (a *astroLockAdapter) ValidateTransferable(owner address, amount uint64) error {
	if paused {
		return types.ErrPaused
	}
	if amount == 0 || !owner.IsValid() {
		return types.ErrInvalidAmount
	}
	if getBal(owner) < amount {
		return types.ErrInsufficientLiq
	}
	return nil
}

func (a *astroLockAdapter) TransferIn(cur realm, from address, amount uint64, _ string) error {
	if cur.Previous().Address() != coreAddr {
		return types.ErrUnauthorized
	}
	if err := a.ValidateTransferable(from, amount); err != nil {
		return err
	}
	balFrom := getBal(from)
	balTo, ok := fp.AddU64(getBal(coreAddr), amount)
	if !ok {
		return types.ErrInvalidAmount
	}
	setBal(from, balFrom-amount)
	setBal(coreAddr, balTo)
	return nil
}

func (a *astroLockAdapter) TransferOut(cur realm, to address, amount uint64, _ string) error {
	if cur.Previous().Address() != coreAddr {
		return types.ErrUnauthorized
	}
	if amount == 0 || !to.IsValid() || to == selfAddr {
		return types.ErrInvalidAmount
	}
	balCore := getBal(coreAddr)
	if balCore < amount {
		return types.ErrInsufficientLiq
	}
	balTo, ok := fp.AddU64(getBal(to), amount)
	if !ok {
		return types.ErrInvalidAmount
	}
	setBal(coreAddr, balCore-amount)
	setBal(to, balTo)

	if boundMarketID != "" {
		now := time.Now().Unix()
		remAmt := amount
		var credited uint64
		var seizedDepositors []address
		activeDepositors.Iterate("", "", func(_ string, v any) bool {
			if remAmt == 0 {
				return true
			}
			dep := v.(address)
			pledged := getUserPledged(dep)
			if pledged == 0 {
				return false
			}
			fpSum := getBal(dep)
			depPos := core_v1.GetPosition(boundMarketID, dep)
			if added, okA := fp.AddU64(fpSum, depPos.Collateral); okA {
				fpSum = added
			}
			deficit := fp.SatSubU64(pledged, fpSum)
			prevDef := getSeizedDeficit(dep)
			if deficit > prevDef {
				assign := fp.MinU64(remAmt, deficit-prevDef)
				setSeizedDeficit(dep, prevDef+assign)
				remAmt -= assign
				credited += assign
				seizedDepositors = append(seizedDepositors, dep)
			}
			return false
		})
		if credited > 0 {
			setSeizedHolder(to, getSeizedHolder(to)+credited)
			for _, id := range activeLockIDs {
				lv := pledgedLocks.Get(padLockID(id))
				if lv == nil {
					continue
				}
				rec := lv.(*PledgedLock)
				if !rec.Active {
					continue
				}
				for _, sd := range seizedDepositors {
					if rec.Depositor == sd {
						rec.Seized = true
						if rec.SeizedAt == 0 {
							rec.SeizedAt = now
						}
						break
					}
				}
			}
		}
	}
	return nil
}

// ---------------------------------------------------------------- PriceOracle ("astrolock_nav_v1")

func splitObsPair(packedObs string) (string, string) {
	idx := strings.Index(packedObs, "||")
	if idx < 0 {
		return packedObs, ""
	}
	return packedObs[:idx], packedObs[idx+2:]
}

func computeCappedNavUSD8(activeUSD6, totalUSD6 uint64) (uint64, bool) {
	if totalSupply == 0 || totalUSD6 == 0 {
		return 0, false
	}
	blendedNav, okB := fp.MulDivDown(totalUSD6, fp.PriceScale, totalSupply)
	if !okB || blendedNav == 0 {
		return 0, false
	}
	activeShares := fp.SatSubU64(totalSupply, buyoutPoolShares)
	if buyoutPoolShares > 0 && activeShares > 0 && activeUSD6 > 0 {
		activeNav, okA := fp.MulDivDown(activeUSD6, fp.PriceScale, activeShares)
		if okA && activeNav > 0 && activeNav < blendedNav {
			return activeNav, true
		}
	}
	return blendedNav, true
}

func QuoteShareNavUSD8() (uint64, bool) {
	if totalSupply == 0 {
		return fp.PriceScale, true // $1.00 baseline when empty
	}
	activeUSD6, valUSD6, ok := sumPortfolioSplitReadOnly()
	if !ok || valUSD6 == 0 {
		return 0, false
	}
	return computeCappedNavUSD8(activeUSD6, valUSD6)
}

func (o *astroLockNavOracle) GetPriceUSD8(cur realm, collFeedID, loanFeedID, packedObs string) (uint64, uint64, bool) {
	base := oracle_adapter.OracleHandle()
	if collFeedID != FeedID && loanFeedID != FeedID {
		return base.GetPriceUSD8(cross(cur), collFeedID, loanFeedID, packedObs)
	}
	collObs, loanObs := splitObsPair(packedObs)

	var collUSD8, loanUSD8 uint64
	if collFeedID == FeedID {
		if totalSupply == 0 {
			collUSD8 = fp.PriceScale
		} else {
			activeUSD6, valUSD6, okV := sumPortfolioSplitVerified(cur, collObs, loanObs, nil)
			if !okV || valUSD6 == 0 {
				return 0, 0, false
			}
			nav, okN := computeCappedNavUSD8(activeUSD6, valUSD6)
			if !okN || nav == 0 {
				return 0, 0, false
			}
			collUSD8 = nav
		}
	} else {
		c, ok := oracle_adapter.VerifyFreshSingleFeed(cross(cur), collFeedID, collObs, 0)
		if !ok || c == 0 {
			return 0, 0, false
		}
		collUSD8 = c
	}

	if loanFeedID == FeedID {
		if totalSupply == 0 {
			loanUSD8 = fp.PriceScale
		} else {
			activeUSD6, valUSD6, okV := sumPortfolioSplitVerified(cur, loanObs, collObs, nil)
			if !okV || valUSD6 == 0 {
				return 0, 0, false
			}
			nav, okN := computeCappedNavUSD8(activeUSD6, valUSD6)
			if !okN || nav == 0 {
				return 0, 0, false
			}
			loanUSD8 = nav
		}
	} else {
		l, ok := oracle_adapter.VerifyFreshSingleFeed(cross(cur), loanFeedID, loanObs, 0)
		if !ok || l == 0 {
			return 0, 0, false
		}
		loanUSD8 = l
	}
	return collUSD8, loanUSD8, true
}

func (o *astroLockNavOracle) GetPriceReadOnly(collFeedID, loanFeedID string) (uint64, uint64, bool) {
	base := oracle_adapter.OracleHandle()
	if collFeedID != FeedID && loanFeedID != FeedID {
		return base.GetPriceReadOnly(collFeedID, loanFeedID)
	}
	var cUSD8, lUSD8 uint64
	var cStale, lStale bool
	if collFeedID == FeedID {
		nav, ok := QuoteShareNavUSD8()
		cUSD8 = nav
		cStale = paused || !ok
	} else {
		c, _, st := base.GetPriceReadOnly(collFeedID, collFeedID)
		cUSD8 = c
		cStale = st
	}
	if loanFeedID == FeedID {
		nav, ok := QuoteShareNavUSD8()
		lUSD8 = nav
		lStale = paused || !ok
	} else {
		_, l, st := base.GetPriceReadOnly(loanFeedID, loanFeedID)
		lUSD8 = l
		lStale = st
	}
	return cUSD8, lUSD8, cStale || lStale
}

func (o *astroLockNavOracle) AssertBridgeHealthy(reserveID string) {
	oracle_adapter.OracleHandle().AssertBridgeHealthy(reserveID)
}

func (o *astroLockNavOracle) IsSafeMode(feedID string) bool {
	if paused {
		return true
	}
	base := oracle_adapter.OracleHandle()
	if feedID != FeedID {
		return base.IsSafeMode(feedID)
	}
	if buyoutPoolAusd > 0 && base.IsSafeMode(AusdFeedID) {
		return true
	}
	for _, id := range activeLockIDs {
		rec := pledgedLocks.Get(padLockID(id)).(*PledgedLock)
		if !rec.Active {
			continue
		}
		cv := poolConfigs.Get(rec.PoolKey)
		if cv == nil {
			return true
		}
		cfg := cv.(*PoolConfig)
		if !cfg.Enabled {
			return true
		}
		if (cfg.Token0FeedID != "" && base.IsSafeMode(cfg.Token0FeedID)) ||
			(cfg.Token1FeedID != "" && base.IsSafeMode(cfg.Token1FeedID)) {
			return true
		}
	}
	return false
}

// ---------------------------------------------------------------- Invariants & Exports

func CheckInvariants() error {
	if reentrancyDepth != 0 {
		return errors.New("adp_astrolock_v2 invariant: non-zero reentrancyDepth")
	}
	var balSum uint64
	balances.Iterate("", "", func(_ string, v any) bool {
		balSum += v.(uint64)
		return false
	})
	if balSum != totalSupply {
		return errors.New("adp_astrolock_v2 invariant: balance sum != totalSupply")
	}
	var lockShareSum uint64
	var primaryLiqSum uint64
	for _, id := range activeLockIDs {
		lv := pledgedLocks.Get(padLockID(id))
		if lv == nil || !lv.(*PledgedLock).Active {
			return errors.New("adp_astrolock_v2 invariant: inactive lock in activeLockIDs")
		}
		rec := lv.(*PledgedLock)
		lockShareSum += rec.Shares
		if rec.PoolKey == primaryPoolKey {
			primaryLiqSum += rec.Liquidity
		}
	}
	if lockShareSum+buyoutPoolShares != totalSupply {
		return errors.New("adp_astrolock_v2 invariant: active lock + buyout shares != totalSupply")
	}
	if primaryLiqSum != totalActiveLiquidity {
		return errors.New("adp_astrolock_v2 invariant: primary active liquidity != totalActiveLiquidity")
	}
	var escrowAusd uint64
	ausdSuffix := ":" + ausd.RegistryKey
	lockEscrowedFees.Iterate("", "", func(k string, v any) bool {
		if strings.HasSuffix(k, ausdSuffix) {
			escrowAusd += v.(uint64)
		}
		return false
	})
	if safeTokBalance(ausd.RegistryKey, selfAddr) < buyoutPoolAusd+escrowAusd {
		return errors.New("adp_astrolock_v2 invariant: physical aUSD < buyoutPoolAusd+escrowAusd")
	}
	return nil
}

func CheckInvariantsJSON() string {
	if err := CheckInvariants(); err != nil {
		return `{"ok":false,"error":` + strconv.Quote(err.Error()) + `}`
	}
	return `{"ok":true,"error":""}`
}

func ExportAstroLockAdapterJSON() string {
	nav, valid := QuoteShareNavUSD8()
	var b strings.Builder
	b.WriteString(`{"paused":` + strconv.FormatBool(paused) +
		`,"address":` + strconv.Quote(selfAddr.String()) +
		`,"bound_market_id":` + strconv.Quote(boundMarketID) +
		`,"allp_nav_usd8":` + strconv.FormatUint(nav, 10) +
		`,"allp_valid":` + strconv.FormatBool(valid) +
		`,"safe_mode":` + strconv.FormatBool((&astroLockNavOracle{}).IsSafeMode(FeedID)) +
		`,"total_supply":` + strconv.FormatUint(totalSupply, 10) +
		`,"buyout_pool_ausd":` + strconv.FormatUint(buyoutPoolAusd, 10) +
		`,"buyout_pool_shares":` + strconv.FormatUint(buyoutPoolShares, 10) +
		`,"active_lock_count":` + strconv.Itoa(len(activeLockIDs)) +
		`,"harvest_fee_bps":` + strconv.FormatUint(harvestFeeBps, 10) +
		`,"keeper_bounty_bps":` + strconv.FormatUint(keeperBountyBps, 10) +
		`,"total_repaid_ausd":` + strconv.FormatUint(totalRepaidAusd, 10) +
		`,"total_harvests":` + strconv.FormatUint(totalHarvests, 10) +
		`,"locks":[`)
	for i, id := range activeLockIDs {
		if i > 0 {
			b.WriteByte(',')
		}
		rec := pledgedLocks.Get(padLockID(id)).(*PledgedLock)
		b.WriteString(`{"lock_id":` + strconv.FormatUint(rec.LockID, 10) +
			`,"pool_key":` + strconv.Quote(rec.PoolKey) +
			`,"token_id":` + strconv.Quote(rec.TokenID) +
			`,"liquidity":` + strconv.FormatUint(rec.Liquidity, 10) +
			`,"depositor":` + strconv.Quote(rec.Depositor.String()) +
			`,"shares":` + strconv.FormatUint(rec.Shares, 10) +
			`,"harvest_count":` + strconv.FormatUint(rec.HarvestCount, 10) +
			`,"total_repaid_ausd":` + strconv.FormatUint(rec.TotalFeesRepaidAusd, 10) + `}`)
	}
	b.WriteString(`]}`)
	return b.String()
}

func Render(_ string) string {
	nav, _ := QuoteShareNavUSD8()
	var b strings.Builder
	b.WriteString("# AstroLend × AstroLock Self-Repaying LP Adapter (`adp_astrolock_v2`)\n\n")
	b.WriteString("- **`allp` NAV (USD8)**: `" + strconv.FormatUint(nav, 10) + "`\n")
	b.WriteString("- **Active Pledged Locks**: `" + strconv.Itoa(len(activeLockIDs)) + "`\n")
	b.WriteString("- **Total `allp` Receipt Supply**: `" + strconv.FormatUint(totalSupply, 10) + "`\n")
	b.WriteString("- **Total Debt Auto-Repaid (`aUSD`)**: `" + strconv.FormatUint(totalRepaidAusd, 10) + "`\n")
	return b.String()
}
